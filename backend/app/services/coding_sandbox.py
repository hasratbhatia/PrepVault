import base64
import time
from typing import Any
import httpx

from app.core.config import get_settings

JUDGE0_LANGUAGE_IDS = {
    "python": 71,      # Python 3.8+
    "java": 62,        # Java (OpenJDK 13+)
    "c": 50,           # C (GCC 9.2+)
    "cpp": 54,         # C++ (GCC 9.2+)
    "javascript": 63,  # Node.js
}

PISTON_RUNTIMES = {
    "python": ("python", "3.10.0"),
    "java": ("java", "15.0.2"),
    "c": ("c", "10.2.0"),
    "cpp": ("c++", "10.2.0"),
    "javascript": ("javascript", "18.15.0"),
}


class SandboxExecutionError(Exception):
    """Raised when the isolated remote sandbox is unavailable or misconfigured."""


class CodingSandboxService:
    """Executes untrusted user code ONLY via isolated external sandbox APIs (Judge0 / Piston).

    Never executes user code on the main FastAPI server process.
    """

    def _run_judge0_single(
        self, language: str, source_code: str, stdin_data: str
    ) -> dict[str, Any]:
        settings = get_settings()
        lang_id = JUDGE0_LANGUAGE_IDS[language]
        base_url = settings.JUDGE0_BASE_URL.rstrip("/")
        if not base_url:
            raise SandboxExecutionError("JUDGE0_BASE_URL is not configured")

        headers: dict[str, str] = {"Content-Type": "application/json"}
        if settings.JUDGE0_API_KEY:
            headers["X-RapidAPI-Key"] = settings.JUDGE0_API_KEY
            headers["X-Auth-Token"] = settings.JUDGE0_API_KEY

        payload = {
            "language_id": lang_id,
            "source_code": base64.b64encode(source_code.encode("utf-8")).decode("ascii"),
            "stdin": base64.b64encode(stdin_data.encode("utf-8")).decode("ascii"),
            "cpu_time_limit": settings.SANDBOX_CPU_TIME_LIMIT,
            "memory_limit": settings.SANDBOX_MEMORY_LIMIT_KB,
        }

        url = f"{base_url}/submissions?base64_encoded=true&wait=true"
        with httpx.Client(timeout=settings.SANDBOX_TIMEOUT_SECONDS) as client:
            resp = client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()

        def _decode_b64(val: str | None) -> str:
            if not val:
                return ""
            try:
                return base64.b64decode(val).decode("utf-8", errors="replace")
            except Exception:
                return val

        stdout = _decode_b64(data.get("stdout"))[: settings.SANDBOX_MAX_OUTPUT_BYTES]
        stderr = _decode_b64(data.get("stderr"))[: settings.SANDBOX_MAX_OUTPUT_BYTES]
        compile_err = _decode_b64(data.get("compile_output"))[: settings.SANDBOX_MAX_OUTPUT_BYTES]
        status_desc = (data.get("status") or {}).get("description", "Unknown")
        status_id = (data.get("status") or {}).get("id", 0)
        time_sec = float(data.get("time") or 0.0)
        memory_kb = int(data.get("memory") or 0)

        return {
            "stdout": stdout,
            "stderr": compile_err or stderr,
            "compile_error": status_id == 6 or bool(compile_err),
            "timed_out": status_id == 5,
            "status_desc": status_desc,
            "time_ms": round(time_sec * 1000.0, 2),
            "memory_kb": memory_kb,
        }

    def _run_piston_single(
        self, language: str, source_code: str, stdin_data: str
    ) -> dict[str, Any]:
        settings = get_settings()
        base_url = settings.PISTON_BASE_URL.rstrip("/")
        runtime_lang, runtime_ver = PISTON_RUNTIMES[language]
        ext = {"python": "py", "java": "java", "cpp": "cpp", "javascript": "js"}[language]
        filename = "Main.java" if language == "java" else f"solution.{ext}"

        payload = {
            "language": runtime_lang,
            "version": runtime_ver,
            "files": [{"name": filename, "content": source_code}],
            "stdin": stdin_data,
            "compile_timeout": settings.SANDBOX_CPU_TIME_LIMIT * 2000,
            "run_timeout": settings.SANDBOX_CPU_TIME_LIMIT * 1000,
            "compile_memory_limit": settings.SANDBOX_MEMORY_LIMIT_KB * 1024,
            "run_memory_limit": settings.SANDBOX_MEMORY_LIMIT_KB * 1024,
        }

        started = time.perf_counter()
        with httpx.Client(timeout=settings.SANDBOX_TIMEOUT_SECONDS) as client:
            resp = client.post(f"{base_url}/execute", json=payload)
            resp.raise_for_status()
            data = resp.json()
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)

        compile_res = data.get("compile") or {}
        if compile_res.get("code", 0) != 0:
            return {
                "stdout": "",
                "stderr": (compile_res.get("stderr") or compile_res.get("output") or "Compilation failed")[: settings.SANDBOX_MAX_OUTPUT_BYTES],
                "compile_error": True,
                "timed_out": False,
                "status_desc": "Compilation Error",
                "time_ms": elapsed_ms,
                "memory_kb": 0,
            }

        run_res = data.get("run") or {}
        stderr = (run_res.get("stderr") or "")[: settings.SANDBOX_MAX_OUTPUT_BYTES]
        stdout = (run_res.get("stdout") or "")[: settings.SANDBOX_MAX_OUTPUT_BYTES]
        signal = run_res.get("signal")
        return {
            "stdout": stdout,
            "stderr": stderr,
            "compile_error": False,
            "timed_out": signal == "SIGKILL",
            "status_desc": "Time Limit Exceeded" if signal == "SIGKILL" else ("Runtime Error" if run_res.get("code", 0) != 0 else "Executed"),
            "time_ms": elapsed_ms,
            "memory_kb": 0,
        }

    def execute_against_test_cases(
        self,
        language: str,
        source_code: str,
        test_cases: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """Run code in isolated sandbox for each test case and aggregate verdict."""
        settings = get_settings()
        provider = (settings.SANDBOX_PROVIDER or "judge0").lower()
        runner = self._run_piston_single if provider == "piston" else self._run_judge0_single

        results: list[dict[str, Any]] = []
        passed_count = 0
        total_time_ms = 0.0
        max_memory_kb = 0
        overall_status = "accepted"
        first_stderr = None

        for idx, tc in enumerate(test_cases, start=1):
            stdin_input = tc.get("input", "")
            expected = str(tc.get("expected_output", "")).strip()
            try:
                exec_res = runner(language, source_code, stdin_input)
            except (httpx.HTTPError, ValueError, KeyError) as exc:
                raise SandboxExecutionError(
                    f"Isolated code execution service ({provider}) could not be reached: {exc}"
                ) from exc

            actual = exec_res["stdout"].strip()
            total_time_ms += float(exec_res.get("time_ms", 0.0))
            max_memory_kb = max(max_memory_kb, int(exec_res.get("memory_kb", 0)))

            if exec_res.get("compile_error"):
                overall_status = "compile_error"
                first_stderr = exec_res.get("stderr")
                results.append(
                    {
                        "case": idx,
                        "passed": False,
                        "status": "compile_error",
                        "actual_output": "",
                        "expected_output": expected if not tc.get("is_hidden") else "[hidden]",
                        "stderr": first_stderr,
                        "time_ms": exec_res.get("time_ms", 0.0),
                    }
                )
                break

            if exec_res.get("timed_out"):
                overall_status = "time_limit_exceeded"
                results.append(
                    {
                        "case": idx,
                        "passed": False,
                        "status": "time_limit_exceeded",
                        "actual_output": actual,
                        "expected_output": expected if not tc.get("is_hidden") else "[hidden]",
                        "stderr": exec_res.get("stderr"),
                        "time_ms": exec_res.get("time_ms", 0.0),
                    }
                )
                continue

            if exec_res.get("stderr") and actual == "":
                if overall_status == "accepted":
                    overall_status = "runtime_error"
                first_stderr = first_stderr or exec_res.get("stderr")
                results.append(
                    {
                        "case": idx,
                        "passed": False,
                        "status": "runtime_error",
                        "actual_output": actual,
                        "expected_output": expected if not tc.get("is_hidden") else "[hidden]",
                        "stderr": exec_res.get("stderr"),
                        "time_ms": exec_res.get("time_ms", 0.0),
                    }
                )
                continue

            is_passed = actual == expected
            if is_passed:
                passed_count += 1
            elif overall_status == "accepted":
                overall_status = "wrong_answer"

            results.append(
                {
                    "case": idx,
                    "passed": is_passed,
                    "status": "accepted" if is_passed else "wrong_answer",
                    "actual_output": actual if not tc.get("is_hidden") else ("[hidden]" if is_passed else actual),
                    "expected_output": expected if not tc.get("is_hidden") else "[hidden]",
                    "stderr": exec_res.get("stderr") or None,
                    "time_ms": exec_res.get("time_ms", 0.0),
                }
            )

        if overall_status == "accepted" and passed_count < len(test_cases):
            overall_status = "wrong_answer"

        return {
            "status": overall_status,
            "passed_test_cases": passed_count,
            "total_test_cases": len(test_cases),
            "execution_time_ms": round(total_time_ms / max(1, len(results)), 2),
            "memory_used_kb": max_memory_kb,
            "test_results": results,
            "stderr": first_stderr,
        }


coding_sandbox_service = CodingSandboxService()
