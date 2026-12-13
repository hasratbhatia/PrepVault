import re
from typing import Any, List, Optional
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.core.config import get_settings
from app.core.database import new_id, serialize_doc, utc_now
from app.services.gamification import award_practice_activity, unlock_badge
from app.services.interview_engine import _fallback_evaluate_answer
from app.services.llm_service import llm_service

TOPIC_STATUSES = (
    "Not Started",
    "In Progress",
    "Pending Assessment",
    "Completed",
    "Weak Topic",
)

# Structured Domain -> Topics learning catalog (zero time-based fields)
LEARNING_TOPICS: List[dict[str, Any]] = [
    # --- Python ---
    {
        "topic_id": "py-data-model",
        "domain": "Python",
        "order": 1,
        "title": "Python Data Structures & Comprehensions",
        "summary": "Lists, tuples, sets, dicts, mutability, shallow vs deep copy, and generator expressions.",
        "key_concepts": [
            "Lists are mutable O(1) indexed sequences; tuples are immutable and hashable when elements are hashable.",
            "Dicts and sets use hash tables providing O(1) average lookup; keys must be hashable.",
            "Generator expressions `(x*x for x in items)` evaluate lazily in O(1) memory unlike list comprehensions.",
            "Avoid mutable default arguments (`def f(x=[])`) by defaulting to `None` inside functions.",
        ],
        "code_example": "def append_item(val, target=None):\n    if target is None:\n        target = []\n    target.append(val)\n    return target",
        "practical_exercises": [
            "Write a generator yielding Fibonacci numbers without storing the sequence in memory.",
            "Explain why `copy.deepcopy` differs from `list.copy()` on nested lists.",
        ],
        "recommended_material": "Review Python Data Model docs on mutability, hashing, and itertools lazy evaluation.",
    },
    {
        "topic_id": "py-decorators-async",
        "domain": "Python",
        "order": 2,
        "title": "Decorators, Context Managers & AsyncIO",
        "summary": "Closures, functools.wraps, `with` protocol (`__enter__`/`__exit__`), GIL, and async/await.",
        "key_concepts": [
            "Decorators wrap callables via closures; `@functools.wraps` preserves `__name__` and `__doc__`.",
            "Context managers guarantee deterministic resource cleanup even when exceptions occur.",
            "CPython's GIL serializes bytecode execution per process; use `asyncio` for I/O-bound concurrency and `multiprocessing` for CPU-bound work.",
        ],
        "code_example": "from functools import wraps\ndef trace(fn):\n    @wraps(fn)\n    def wrapper(*args, **kwargs):\n        return fn(*args, **kwargs)\n    return wrapper",
        "practical_exercises": [
            "Implement a timing context manager using `@contextlib.contextmanager`.",
            "Compare `asyncio.gather` vs `ThreadPoolExecutor` for concurrent HTTP calls.",
        ],
        "recommended_material": "Practice writing custom decorators with arguments and `async with` context managers.",
    },
    {
        "topic_id": "py-oop-typing",
        "domain": "Python",
        "order": 3,
        "title": "OOP, Dataclasses & Pydantic Validation",
        "summary": "MRO, ABCs, Protocols, dataclasses, and strict runtime schema validation.",
        "key_concepts": [
            "Method Resolution Order (MRO) uses C3 linearization (`cls.__mro__`).",
            "`typing.Protocol` enables structural subtyping (duck typing with static type checking).",
            "Pydantic models enforce type coercion, field constraints, and strict JSON validation at API boundaries.",
        ],
        "code_example": "from pydantic import BaseModel, Field\nclass UserIn(BaseModel):\n    name: str = Field(min_length=2)\n    age: int = Field(ge=18)",
        "practical_exercises": [
            "Define an abstract base class `StorageProvider` and two concrete implementations.",
            "Write a Pydantic validator checking password strength.",
        ],
        "recommended_material": "Study Python MRO, `abc.ABC`, and Pydantic v2 `field_validator` patterns.",
    },

    # --- Java ---
    {
        "topic_id": "java-jvm-oop",
        "domain": "Java",
        "order": 1,
        "title": "JVM Memory, OOP & Interfaces",
        "summary": "Stack vs Heap, garbage collection, polymorphism, abstract classes vs interfaces.",
        "key_concepts": [
            "Primitives and stack frames live on thread stacks; objects live on the shared Heap managed by GC.",
            "Interfaces define capability contracts (supporting multiple implementation + default methods), while abstract classes share state.",
            "`equals()` and `hashCode()` must remain consistent so HashMap/HashSet lookups work properly.",
        ],
        "code_example": "public record Point(int x, int y) {}\n// Records auto-generate immutable fields, equals, hashCode, and toString",
        "practical_exercises": [
            "Implement `equals` and `hashCode` cleanly for a `Student(id, email)` class.",
            "Explain G1GC young vs old generation collection.",
        ],
        "recommended_material": "Review Java Memory Model, `equals`/`hashCode` contract, and Java 17+ records.",
    },
    {
        "topic_id": "java-collections-streams",
        "domain": "Java",
        "order": 2,
        "title": "Java Collections & Stream API",
        "summary": "HashMap internals (treeification), ConcurrentHashMap, Optional, and functional Streams.",
        "key_concepts": [
            "Java 8+ HashMap converts long collision buckets (>8 nodes) into balanced red-black trees for O(log n) worst-case lookup.",
            "`ConcurrentHashMap` uses fine-grained CAS/bucket synchronization instead of locking the entire map.",
            "Streams are lazy pipelines (`filter`, `map`) evaluated only when a terminal op (`collect`, `reduce`) executes.",
        ],
        "code_example": "var top = users.stream().filter(u -> u.active()).map(User::email).toList();",
        "practical_exercises": [
            "Group a list of orders by status using `Collectors.groupingBy`.",
            "Explain why `ArrayList` beats `LinkedList` for most cache-friendly workloads.",
        ],
        "recommended_material": "Study HashMap bucket treeification, `Optional.orElseGet`, and Streams.",
    },

    # --- Data Structures & Algorithms ---
    {
        "topic_id": "dsa-arrays-hashing",
        "domain": "Data Structures & Algorithms",
        "order": 1,
        "title": "Arrays, Two Pointers & Sliding Window",
        "summary": "Prefix sums, O(n) hash maps, fixed/variable sliding windows, and monotonic bounds.",
        "key_concepts": [
            "Hash maps trade O(n) space to convert O(n^2) pair/lookup searches into O(n) time.",
            "Sliding window shrinks the left pointer when a constraint breaks, visiting each element at most twice -> O(n).",
            "Prefix sums allow O(1) subarray sum queries after O(n) preprocessing.",
        ],
        "code_example": "seen = {}\nfor i, x in enumerate(nums):\n    if target - x in seen: return [seen[target - x], i]\n    seen[x] = i",
        "practical_exercises": [
            "Solve Longest Substring Without Repeating Characters in O(n) time.",
            "Count subarrays summing to K using a prefix-sum frequency dictionary.",
        ],
        "recommended_material": "Practice Two Pointers and Variable Sliding Window invariants.",
    },
    {
        "topic_id": "dsa-trees-graphs",
        "domain": "Data Structures & Algorithms",
        "order": 2,
        "title": "Trees, Graphs, BFS/DFS & Topological Sort",
        "summary": "BST properties, level-order BFS, cycle detection, Kahn's algorithm, and shortest paths.",
        "key_concepts": [
            "BFS uses a FIFO queue and guarantees shortest path in unweighted graphs in O(V + E).",
            "DFS uses recursion/stack for backtracking, connected components, and cycle detection.",
            "Kahn's topological sort processes nodes with in-degree 0 to schedule DAG dependencies or detect cycles.",
        ],
        "code_example": "from collections import deque\nq = deque([i for i in range(n) if indeg[i] == 0])",
        "practical_exercises": [
            "Detect whether a directed graph contains a cycle using 3-color DFS.",
            "Find shortest path in a binary matrix using BFS.",
        ],
        "recommended_material": "Revise BFS vs DFS space trade-offs and Dijkstra's priority queue relaxation.",
    },
    {
        "topic_id": "dsa-dp-greedy",
        "domain": "Data Structures & Algorithms",
        "order": 3,
        "title": "Dynamic Programming & Greedy Algorithms",
        "summary": "Optimal substructure, overlapping subproblems, memoization vs tabulation, and interval scheduling.",
        "key_concepts": [
            "Greedy works only when a local optimal choice leads to a global optimum (e.g., sorting intervals by end time).",
            "DP stores subproblem results to avoid exponential recomputation: top-down memoization or bottom-up tabulation.",
            "Identify state variables, transition recurrence, base cases, and space-compression opportunities.",
        ],
        "code_example": "dp = [float('inf')] * (amount + 1)\ndp[0] = 0\nfor c in coins:\n    for a in range(c, amount + 1): dp[a] = min(dp[a], dp[a - c] + 1)",
        "practical_exercises": [
            "Compare 0/1 Knapsack vs Unbounded Knapsack loop ordering.",
            "Solve Coin Change with bottom-up 1D DP.",
        ],
        "recommended_material": "Practice state definition and recurrence derivation for 1D/2D DP.",
    },

    # --- Web Development ---
    {
        "topic_id": "web-js-react",
        "domain": "Web Development",
        "order": 1,
        "title": "JavaScript Event Loop & React Architecture",
        "summary": "Call stack, microtasks vs macrotasks, closures, reconciliation keys, and hooks lifecycle.",
        "key_concepts": [
            "Microtasks (`Promise.then`, `queueMicrotask`) drain completely before the next macrotask (`setTimeout`).",
            "React keys give list items stable identity across renders; using array indexes breaks reordering/deletions.",
            "Cleanup functions returned from `useEffect` prevent memory leaks and stale async race conditions.",
        ],
        "code_example": "useEffect(() => {\n  let active = true;\n  fetchData().then(d => { if (active) setData(d); });\n  return () => { active = false; };\n}, []);",
        "practical_exercises": [
            "Predict execution order of nested `setTimeout` and `Promise.resolve().then()`.",
            "Fix a stale closure inside `setInterval` using functional state updates.",
        ],
        "recommended_material": "Study browser event loop phases, React reconciliation, and memoization.",
    },
    {
        "topic_id": "web-rest-security",
        "domain": "Web Development",
        "order": 2,
        "title": "REST APIs, JWT Auth & Web Security",
        "summary": "HTTP idempotency, access + refresh JWTs, CORS, XSS/CSRF prevention, and rate limiting.",
        "key_concepts": [
            "Short-lived JWT access tokens reduce blast radius; refresh tokens enable renewal and revocation.",
            "Idempotency keys prevent duplicate side effects when clients retry timed-out POST requests.",
            "Never trust client input: validate schemas strictly, escape/sanitize HTML to prevent XSS, and enforce RBAC server-side.",
        ],
        "code_example": "@router.post('/orders')\ndef create_order(idempotency_key: str = Header(...)):\n    # Lookup/store response atomically by key",
        "practical_exercises": [
            "Design an authentication flow separating Student, Professional, and Admin RBAC.",
            "Explain how CORS preflight `OPTIONS` checks work.",
        ],
        "recommended_material": "Review OWASP Top 10 web controls, JWT security, and HTTP status codes.",
    },

    # --- Machine Learning & Data Science ---
    {
        "topic_id": "ml-supervised-eval",
        "domain": "Machine Learning",
        "order": 1,
        "title": "Bias-Variance Tradeoff & Model Evaluation",
        "summary": "Overfitting vs underfitting, regularization (L1/L2), precision/recall/F1, ROC-AUC, and data leakage.",
        "key_concepts": [
            "High bias = underfitting; high variance = overfitting. Regularization (L1 Lasso / L2 Ridge) penalizes complexity.",
            "For imbalanced datasets, Accuracy misleads—evaluate Precision, Recall, F1, and PR-AUC.",
            "Prevent data leakage by fitting scalers/imputers strictly on training folds inside cross-validation.",
        ],
        "code_example": "from sklearn.pipeline import make_pipeline\npipe = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))",
        "practical_exercises": [
            "Explain why fitting `StandardScaler` before `train_test_split` leaks test distribution.",
            "Choose between optimizing Recall vs Precision for fraud detection.",
        ],
        "recommended_material": "Review cross-validation pipelines, confusion matrices, and L1 vs L2 sparsity.",
    },
    {
        "topic_id": "ml-nlp-transformers",
        "domain": "Machine Learning",
        "order": 2,
        "title": "NLP Pipelines, Embeddings & Transformers",
        "summary": "Tokenization, TF-IDF vs dense embeddings, self-attention, fine-tuning, and RAG evaluation.",
        "key_concepts": [
            "TF-IDF captures lexical term importance; dense embeddings capture semantic similarity.",
            "Self-attention computes `softmax(QK^T / sqrt(d_k))V` to model long-range token dependencies in parallel.",
            "Evaluate RAG/NLP systems on retrieval recall, groundedness, and strict structured JSON output reliability.",
        ],
        "code_example": "# Scaled Dot-Product Attention: weights = softmax((Q @ K.T) / sqrt(d_k)); out = weights @ V",
        "practical_exercises": [
            "Compare Bag-of-Words/TF-IDF vs Transformer embeddings for sentiment analysis.",
            "Explain why dividing by `sqrt(d_k)` stabilizes gradients in attention.",
        ],
        "recommended_material": "Study Attention mechanism, cosine similarity, and hallucination mitigation.",
    },
    {
        "topic_id": "ds-pandas-sql",
        "domain": "Data Science",
        "order": 1,
        "title": "Exploratory Data Analysis, Pandas & SQL Windows",
        "summary": "Vectorized Pandas, missing data strategies, window functions (`RANK`, `LAG`), and A/B testing.",
        "key_concepts": [
            "Vectorized NumPy/Pandas ops run in C loops orders of magnitude faster than `df.iterrows()`.",
            "SQL window functions (`ROW_NUMBER()`, `RANK()`, `SUM() OVER (...)`) compute aggregates without collapsing rows.",
            "A/B test significance requires checking sample size/power, p-value, confidence intervals, and novelty effects.",
        ],
        "code_example": "SELECT user_id, score, RANK() OVER (PARTITION BY domain ORDER BY score DESC) AS rnk FROM scores;",
        "practical_exercises": [
            "Write a SQL query finding the top 2 highest-scoring interviews per domain.",
            "Explain the difference between `WHERE` and `HAVING` in SQL.",
        ],
        "recommended_material": "Practice SQL window functions, cohort retention queries, and hypothesis testing.",
    },

    # --- DBMS & System Design ---
    {
        "topic_id": "dbms-acid-indexing",
        "domain": "DBMS & SQL",
        "order": 1,
        "title": "ACID Transactions, Isolation & B-Tree Indexing",
        "summary": "Atomicity, isolation anomalies, B-Tree vs Hash indexes, composite index ordering, and query plans.",
        "key_concepts": [
            "ACID guarantees transaction safety; isolation levels (Read Committed, Repeatable Read, Serializable) trade throughput for consistency.",
            "B-Tree indexes accelerate equality and range queries in O(log N) but add write overhead on INSERT/UPDATE/DELETE.",
            "Composite indexes follow leftmost-prefix / ESR (Equality -> Sort -> Range) rules.",
        ],
        "code_example": "CREATE INDEX ix_sessions_user_status ON interview_sessions (user_id, status);",
        "practical_exercises": [
            "Explain dirty reads, non-repeatable reads, and phantom reads.",
            "Use `EXPLAIN ANALYZE` reasoning to spot a sequential scan bottleneck.",
        ],
        "recommended_material": "Review B-Tree indexing trade-offs, MVCC, and SQL join semantics.",
    },
    {
        "topic_id": "sd-caching-ratelimit",
        "domain": "System Design",
        "order": 1,
        "title": "Distributed Caching, Rate Limiting & Scalability",
        "summary": "Cache-aside invalidation, thundering herd mitigation, Redis token bucket, and consistent hashing.",
        "key_concepts": [
            "Cache-aside updates DB first and invalidates cache keys; TTL acts as a safety net against stale reads.",
            "Prevent cache stampedes on hot keys using singleflight locks or probabilistic early refresh.",
            "Distributed rate limiting uses Redis atomic Lua scripts (Token Bucket / Sliding Window) partitioned by client key.",
        ],
        "code_example": "-- Atomic Redis Lua token bucket checks tokens & refills based on elapsed timestamp",
        "practical_exercises": [
            "Design a 50k RPS API rate limiter with fail-open vs fail-closed fallback.",
            "Explain consistent hashing with virtual nodes for cache sharding.",
        ],
        "recommended_material": "Study CAP theorem trade-offs, Transactional Outbox, and load balancing.",
    },
]

TOPIC_BY_ID = {t["topic_id"]: t for t in LEARNING_TOPICS}
LEARNING_DOMAINS = sorted({t["domain"] for t in LEARNING_TOPICS})


class AssessmentQuestionSchema(BaseModel):
    question_id: str
    question_type: str = "open_ended"  # mcq | open_ended
    prompt: str
    options: Optional[List[str]] = None
    correct_option: Optional[str] = None
    ideal_answer: str
    rubric: List[str] = Field(default_factory=list)


class GeneratedAssessmentSchema(BaseModel):
    questions: List[AssessmentQuestionSchema] = Field(min_length=3, max_length=6)


class TopicAnswerSubmission(BaseModel):
    question_id: str
    answer_text: str


def _ensure_topic_progress_doc(db: Database, user_id: str, topic: dict[str, Any]) -> dict[str, Any]:
    existing = db.topic_progress.find_one({"user_id": user_id, "topic_id": topic["topic_id"]})
    if existing:
        return existing
    now = utc_now()
    doc = {
        "_id": new_id(),
        "user_id": user_id,
        "topic_id": topic["topic_id"],
        "domain": topic["domain"],
        "topic_title": topic["title"],
        "status": "Not Started",
        "studied": False,
        "attempts_count": 0,
        "last_score_percent": None,
        "best_score_percent": None,
        "last_incorrect_explanations": [],
        "extra_practice_questions": [],
        "completed_at": None,
        "created_at": now,
        "updated_at": now,
    }
    db.topic_progress.insert_one(doc)
    return doc


def get_domain_roadmap(db: Database, user_id: str, domain: Optional[str] = None) -> dict[str, Any]:
    """Return domains, topics, and automatically computed statuses from MongoDB."""
    progress_map = {
        doc["topic_id"]: serialize_doc(doc)
        for doc in db.topic_progress.find({"user_id": user_id})
    }

    topics_out = []
    for t in LEARNING_TOPICS:
        if domain and t["domain"].lower() != domain.lower():
            continue
        prog = progress_map.get(t["topic_id"])
        status = prog["status"] if prog else "Not Started"
        topics_out.append(
            {
                **t,
                "status": status,
                "is_completed": status == "Completed",
                "attempts_count": prog.get("attempts_count", 0) if prog else 0,
                "last_score_percent": prog.get("last_score_percent") if prog else None,
                "best_score_percent": prog.get("best_score_percent") if prog else None,
            }
        )

    all_stats = compute_learning_progress_summary(db, user_id)
    return {
        "domains": LEARNING_DOMAINS,
        "selected_domain": domain,
        "topics": topics_out,
        "summary": all_stats,
    }


def open_topic_for_study(db: Database, user: dict[str, Any], topic_id: str) -> dict[str, Any]:
    """Mark a Not Started topic as In Progress automatically when opened for study."""
    topic = TOPIC_BY_ID.get(topic_id)
    if not topic:
        raise ValueError("Learning topic not found")

    prog = _ensure_topic_progress_doc(db, user["id"], topic)
    now = utc_now()
    if prog["status"] == "Not Started":
        db.topic_progress.update_one(
            {"_id": prog["_id"]},
            {"$set": {"status": "In Progress", "studied": True, "updated_at": now}},
        )
        prog["status"] = "In Progress"
        prog["studied"] = True

    return {
        "topic": topic,
        "progress": serialize_doc(prog),
    }


def _generate_topic_assessment_questions(topic: dict[str, Any]) -> tuple[list[dict[str, Any]], str]:
    """Generate 4 topic-specific assessment questions (2 MCQ + 2 conceptual) via Gemini or deterministic fallback."""
    system_prompt = (
        "You are an educational assessment designer for PrepVault. "
        "Generate 4 rigorous, unambiguous assessment questions strictly testing the given topic. "
        "Include 2 MCQs (with 4 options and exact correct_option matching one option) and 2 open_ended questions. "
        "Return strict JSON: {questions: [{question_id, question_type, prompt, options, correct_option, ideal_answer, rubric}]}."
    )
    user_prompt = (
        f"Domain: {topic['domain']}\n"
        f"Topic: {topic['title']}\n"
        f"Summary: {topic['summary']}\n"
        f"Key Concepts: {topic['key_concepts']}\n"
    )

    def _fb() -> GeneratedAssessmentSchema:
        kc = topic["key_concepts"]
        q1_ans = kc[0]
        q2_ans = kc[1] if len(kc) > 1 else kc[0]
        return GeneratedAssessmentSchema(
            questions=[
                AssessmentQuestionSchema(
                    question_id=f"{topic['topic_id']}_q1",
                    question_type="mcq",
                    prompt=f"Which statement accurately describes a core principle of {topic['title']}?",
                    options=[
                        q1_ans,
                        "It eliminates all space complexity by disabling caching and memory allocation.",
                        "It only executes on single-threaded blocking hardware without abstractions.",
                        "None of the concepts apply in production engineering.",
                    ],
                    correct_option=q1_ans,
                    ideal_answer=q1_ans,
                    rubric=["Identifies accurate concept"],
                ),
                AssessmentQuestionSchema(
                    question_id=f"{topic['topic_id']}_q2",
                    question_type="mcq",
                    prompt=f"When applying {topic['title']} in practice, which statement is true?",
                    options=[
                        "Always ignore trade-offs and default to brute-force O(n^2) loops.",
                        q2_ans,
                        "Schema validation and edge-case checks should be omitted in production.",
                        "Concurrency and memory limits have zero impact on runtime behavior.",
                    ],
                    correct_option=q2_ans,
                    ideal_answer=q2_ans,
                    rubric=["Applies practical principle"],
                ),
                AssessmentQuestionSchema(
                    question_id=f"{topic['topic_id']}_q3",
                    question_type="open_ended",
                    prompt=f"In your own words, explain {topic['title']} and why its key trade-off matters in real projects.",
                    options=None,
                    correct_option=None,
                    ideal_answer=f"{topic['summary']} {' '.join(kc[:2])}",
                    rubric=[kc[0][:80], "Explains practical trade-off or example"],
                ),
                AssessmentQuestionSchema(
                    question_id=f"{topic['topic_id']}_q4",
                    question_type="open_ended",
                    prompt=f"Solve or explain this exercise from {topic['title']}: {topic['practical_exercises'][0]}",
                    options=None,
                    correct_option=None,
                    ideal_answer=f"{' '.join(kc)} Example: {topic['code_example']}",
                    rubric=[kc[-1][:80], "Concrete steps or example"],
                ),
            ]
        )

    generated, provider = llm_service.generate_structured(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        schema_cls=GeneratedAssessmentSchema,
        fallback_fn=_fb,
        use_cache=False,
    )
    return [q.model_dump() for q in generated.questions], provider


def initiate_topic_assessment(
    db: Database, user: dict[str, Any], topic_id: str, is_retest: bool = False
) -> dict[str, Any]:
    """Transition topic to Pending Assessment (unless Weak Topic retest) and generate assessment."""
    topic = TOPIC_BY_ID.get(topic_id)
    if not topic:
        raise ValueError("Learning topic not found")

    prog = _ensure_topic_progress_doc(db, user["id"], topic)
    now = utc_now()
    if prog["status"] in {"Not Started", "In Progress"} and not is_retest:
        db.topic_progress.update_one(
            {"_id": prog["_id"]},
            {"$set": {"status": "Pending Assessment", "studied": True, "updated_at": now}},
        )
        prog["status"] = "Pending Assessment"

    questions, provider = _generate_topic_assessment_questions(topic)
    settings = get_settings()
    assessment_doc = {
        "_id": new_id(),
        "user_id": user["id"],
        "topic_id": topic_id,
        "domain": topic["domain"],
        "topic_title": topic["title"],
        "is_retest": is_retest,
        "passing_score_percent": settings.TOPIC_ASSESSMENT_PASSING_SCORE,
        "questions": questions,
        "provider_used": provider,
        "status": "in_progress",
        "score_percent": None,
        "passed": None,
        "results": [],
        "created_at": now,
        "completed_at": None,
    }
    db.topic_assessments.insert_one(assessment_doc)

    # Strip answers before returning to learner
    public_questions = []
    for q in questions:
        q_copy = dict(q)
        q_copy.pop("correct_option", None)
        q_copy.pop("ideal_answer", None)
        public_questions.append(q_copy)

    out = serialize_doc(assessment_doc)
    out["questions"] = public_questions
    return {"assessment": out, "progress": serialize_doc(prog)}


def submit_topic_assessment(
    db: Database,
    user: dict[str, Any],
    assessment_id: str,
    answers: list[dict[str, str]],
) -> dict[str, Any]:
    """Grade topic assessment and automatically update topic status (Completed >=70% else Weak Topic)."""
    assessment = db.topic_assessments.find_one({"_id": assessment_id, "user_id": user["id"]})
    if not assessment:
        raise ValueError("Assessment not found")
    if assessment.get("status") == "completed":
        raise ValueError("Assessment has already been submitted")

    topic = TOPIC_BY_ID.get(assessment["topic_id"])
    ans_map = {a["question_id"]: a["answer_text"].strip() for a in answers}

    results = []
    total_points = 0.0
    max_points = len(assessment["questions"]) * 10.0
    incorrect_explanations = []

    for q in assessment["questions"]:
        qid = q["question_id"]
        user_ans = ans_map.get(qid, "")
        if q.get("question_type") == "mcq" and q.get("correct_option"):
            is_correct = user_ans.lower() == str(q["correct_option"]).strip().lower()
            pts = 10.0 if is_correct else 0.0
            feedback = (
                "Correct!"
                if is_correct
                else f"Incorrect. Correct answer: {q['correct_option']}. Explanation: {q['ideal_answer']}"
            )
            if not is_correct:
                incorrect_explanations.append(
                    {"question": q["prompt"], "your_answer": user_ans or "(blank)", "explanation": feedback}
                )
        else:
            if not user_ans:
                pts = 0.0
                feedback = f"No answer provided. Expected: {q['ideal_answer']}"
                is_correct = False
            else:
                eval_res = _fallback_evaluate_answer(
                    question_text=q["prompt"],
                    ideal_answer=q["ideal_answer"],
                    rubric=q.get("rubric", []),
                    answer_text=user_ans,
                    input_mode="text",
                )
                pts = eval_res.overall_score
                is_correct = pts >= 6.5
                feedback = (
                    f"Score {pts}/10. " + (eval_res.weaknesses[0] if eval_res.weaknesses else "Good explanation.")
                )
                if not is_correct:
                    incorrect_explanations.append(
                        {
                            "question": q["prompt"],
                            "your_answer": user_ans,
                            "explanation": f"{feedback} Model answer: {q['ideal_answer']}",
                        }
                    )

        total_points += pts
        results.append(
            {
                "question_id": qid,
                "prompt": q["prompt"],
                "your_answer": user_ans,
                "score": round(pts, 1),
                "is_correct": is_correct,
                "feedback": feedback,
                "ideal_answer": q["ideal_answer"],
            }
        )

    score_percent = round((total_points / max(1.0, max_points)) * 100.0, 1)
    passing_threshold = int(assessment.get("passing_score_percent", 70))
    passed = score_percent >= passing_threshold
    new_status = "Completed" if passed else "Weak Topic"

    now = utc_now()
    db.topic_assessments.update_one(
        {"_id": assessment_id},
        {
            "$set": {
                "status": "completed",
                "score_percent": score_percent,
                "passed": passed,
                "results": results,
                "completed_at": now,
            }
        },
    )

    prog = _ensure_topic_progress_doc(db, user["id"], topic)
    prev_best = prog.get("best_score_percent") or 0.0
    extra_practice = []
    if not passed and topic:
        extra_practice = [
            f"Practice Drill: {ex}" for ex in topic.get("practical_exercises", [])
        ] + [f"Concept Check: Explain {kc}" for kc in topic.get("key_concepts", [])[:2]]

    db.topic_progress.update_one(
        {"_id": prog["_id"]},
        {
            "$set": {
                "status": new_status,
                "last_score_percent": score_percent,
                "best_score_percent": max(prev_best, score_percent),
                "last_incorrect_explanations": incorrect_explanations,
                "extra_practice_questions": extra_practice,
                "completed_at": now if passed else prog.get("completed_at"),
                "updated_at": now,
            },
            "$inc": {"attempts_count": 1},
        },
    )

    # Keep interview weak topic recommendation in sync
    if not passed:
        db.recommendations.update_one(
            {"user_id": user["id"], "topic": topic["title"], "type": "weak_topic_retest"},
            {
                "$set": {
                    "user_id": user["id"],
                    "topic": topic["title"],
                    "domain": topic["domain"],
                    "type": "weak_topic_retest",
                    "priority": 1,
                    "title": f"Retake {topic['title']} Assessment ({score_percent}%)",
                    "reason": f"Scored {score_percent}% (passing threshold {passing_threshold}%). Review explanations & retest.",
                    "action_url": "/weak-topics",
                    "status": "pending",
                    "updated_at": now,
                },
                "$setOnInsert": {"_id": new_id(), "created_at": now},
            },
            upsert=True,
        )
    else:
        db.recommendations.update_many(
            {"user_id": user["id"], "topic": topic["title"]},
            {"$set": {"status": "completed", "updated_at": now}},
        )

    award_practice_activity(db, user["id"], user["role"], xp_earned=80 if passed else 20)
    if passed:
        completed_topics = db.topic_progress.count_documents({"user_id": user["id"], "status": "Completed"})
        if completed_topics >= 3:
            unlock_badge(db, user["id"], user["role"], "high_scorer")

    updated_assessment = serialize_doc(db.topic_assessments.find_one({"_id": assessment_id}))
    updated_progress = serialize_doc(db.topic_progress.find_one({"_id": prog["_id"]}))
    return {
        "assessment": updated_assessment,
        "progress": updated_progress,
        "passed": passed,
        "passing_score_percent": passing_threshold,
    }


def compute_learning_progress_summary(db: Database, user_id: str) -> dict[str, Any]:
    """Compute exact topic-based learning counts automatically from DB (zero time tracking)."""
    total_available = len(LEARNING_TOPICS)
    records = list(db.topic_progress.find({"user_id": user_id}))
    status_counts = {
        "In Progress": 0,
        "Pending Assessment": 0,
        "Completed": 0,
        "Weak Topic": 0,
    }
    for r in records:
        st = r.get("status")
        if st in status_counts:
            status_counts[st] += 1

    studied = sum(status_counts.values())
    not_started = max(0, total_available - studied)
    mastery_percent = round((status_counts["Completed"] / max(1, total_available)) * 100.0, 1)

    return {
        "total_topics_available": total_available,
        "total_topics_studied": studied,
        "not_started_count": not_started,
        "in_progress_count": status_counts["In Progress"],
        "pending_assessment_count": status_counts["Pending Assessment"],
        "completed_count": status_counts["Completed"],
        "weak_topics_count": status_counts["Weak Topic"],
        "topic_mastery_percent": mastery_percent,
    }


def get_weak_topics_detail(db: Database, user_id: str) -> dict[str, Any]:
    """Return weak topics from failed assessments and interview weakness records."""
    weak_docs = [
        serialize_doc(d)
        for d in db.topic_progress.find({"user_id": user_id, "status": "Weak Topic"}).sort("updated_at", -1)
    ]
    enriched = []
    for doc in weak_docs:
        meta = TOPIC_BY_ID.get(doc["topic_id"], {})
        enriched.append(
            {
                **doc,
                "summary": meta.get("summary", ""),
                "recommended_material": meta.get("recommended_material", "Review topic notes and examples."),
                "key_concepts": meta.get("key_concepts", []),
            }
        )

    interview_weak = [
        serialize_doc(d)
        for d in db.progress.find({"user_id": user_id, "is_weak_flagged": True}).sort("average_score", 1)
    ]
    return {
        "weak_topics": enriched,
        "interview_weak_areas": interview_weak,
    }
