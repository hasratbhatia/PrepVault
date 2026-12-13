import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { apiClient } from "./api/client";
import * as AuthContextModule from "./context/AuthContext";
import AnalyticsPage from "./pages/AnalyticsPage";
import InterviewSetupPage from "./pages/InterviewSetupPage";
import WeakTopicsPage from "./pages/WeakTopicsPage";

vi.mock("recharts", async () => {
  const actual = await vi.importActual("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div style={{ width: 600, height: 240 }}>{children}</div>,
  };
});

vi.mock("./api/client", () => ({
  apiClient: {
    get: vi.fn().mockImplementation((url) => {
      if (url === "/profile/catalog") {
        return Promise.resolve({
          data: {
            job_roles: [{ slug: "sde", name: "Software Development Engineer (SDE)" }],
          },
        });
      }
      if (url === "/resumes") {
        return Promise.resolve({ data: { resumes: [] } });
      }
      if (url === "/analytics/dashboard") {
        return Promise.resolve({
          data: {
            readiness: { readiness_score: 0 },
            learning_stats: {
              total_topics_available: 16,
              total_topics_studied: 0,
              completed_count: 0,
              in_progress_count: 0,
              pending_assessment_count: 0,
              weak_topics_count: 0,
              topic_mastery_percent: 0,
            },
            coding_stats: {
              total_attempted_questions: 0,
              solved_questions: 0,
              unsolved_questions: 0,
              accuracy_percent: 0,
              by_language: [],
              by_topic: [],
            },
            interview_stats: {
              total_completed: 0,
              average_score: 0,
              technical_performance: 0,
              communication_performance: 0,
              strong_areas: [],
              weak_areas: [],
            },
            resume_stats: {
              latest_ats_score: null,
              latest_jd_compatibility: null,
              missing_skills: [],
            },
            gamification: {
              xp_points: 0,
              longest_streak: 0,
              unlocked_count: 0,
              total_badges: 7,
              achievements: [],
            },
            score_trend: [],
            category_breakdown: [],
          },
        });
      }
      if (url === "/learning/weak-topics") {
        return Promise.resolve({
          data: {
            weak_topics: [
              {
                topic_id: "py-async",
                domain: "Python",
                topic_title: "Concurrency, AsyncIO & GIL",
                last_score_percent: 45,
                recommended_material: "Review event loop mechanics and GIL contention.",
                last_incorrect_explanations: [
                  {
                    question: "What does the GIL lock?",
                    your_answer: "Database locks",
                    explanation: "CPython bytecode execution.",
                  },
                ],
                extra_practice_questions: ["Explain asyncio event loop vs multiprocessing."],
              },
            ],
            interview_weak_areas: [],
          },
        });
      }
      return Promise.resolve({ data: { status: "ok", database: "connected" } });
    }),
    post: vi.fn(),
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() },
    },
  },
  getApiErrorMessage: vi.fn((e) => e?.message || "Error"),
}));

vi.mock("./components/Layout", () => ({
  default: ({ title, children }) => (
    <div>
      <h1>{title}</h1>
      <div>{children}</div>
    </div>
  ),
}));

vi.mock("./context/ToastContext", () => ({
  ToastProvider: ({ children }) => <>{children}</>,
  useToast: () => ({ addToast: vi.fn() }),
}));

describe("PrepVault App", () => {
  it("launches directly to login and registration entry on root path", async () => {
    window.history.pushState({}, "", "/");
    render(<App />);
    expect(await screen.findByText(/Sign in to PrepVault/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Register$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Admin Login/i })).toBeInTheDocument();
  });

  it("starts registration fields empty and supports domain-based multi-skill selection", async () => {
    window.history.pushState({}, "", "/register");
    render(<App />);

    expect(screen.getByPlaceholderText(/Enter college or university name/i)).toHaveValue("");
    const roleSelect = screen.getByDisplayValue(/Select target role \/ domain/i);
    expect(roleSelect).toHaveValue("");
    expect(screen.getByRole("button", { name: /Select Target Job Role first to choose skills/i })).toBeDisabled();

    // Select a domain -> skills dropdown unlocks with domain skills & allows multi-select
    fireEvent.change(roleSelect, { target: { value: "Backend Developer" } });
    const skillsBtn = screen.getByRole("button", { name: /Select skills for Backend Developer/i });
    expect(skillsBtn).not.toBeDisabled();
    fireEvent.click(skillsBtn);
    fireEvent.click(screen.getByRole("button", { name: /^Python$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^FastAPI$/i }));
    expect(screen.getByText(/2 skills selected/i)).toBeInTheDocument();

    // Switch to Working Professional
    fireEvent.click(screen.getByText(/2. Working Professional/i));
    expect(screen.getByPlaceholderText(/Enter company name/i)).toHaveValue("");
    expect(screen.getByDisplayValue(/Select career transition/i)).toHaveValue("");
  });

  it("renders all 4 mock interview difficulty levels and resume-based mode", async () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: { role: "student", profile: { target_job_role: "SDE", preferred_difficulty: "beginner" } },
      loading: false,
    });

    render(
      <MemoryRouter>
        <InterviewSetupPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith("/profile/catalog"));
    for (const level of ["Beginner", "Intermediate", "Advanced", "Expert"]) {
      expect(screen.getByText(level)).toBeInTheDocument();
    }
    expect(screen.getByText(/Resume-Based/i)).toBeInTheDocument();
  });

  it("renders weak topics with previous assessment score and retest action", async () => {
    render(
      <MemoryRouter>
        <WeakTopicsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Concurrency, AsyncIO & GIL/i)).toBeInTheDocument();
    expect(screen.getByText(/45%/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retake Assessment/i })).toBeInTheDocument();
  });

  it("renders analytics page cleanly without runtime errors", async () => {
    render(
      <MemoryRouter>
        <AnalyticsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Readiness Score/i)).toBeInTheDocument();
    expect(screen.getByText(/Learning Statistics/i)).toBeInTheDocument();
    expect(screen.getByText(/Coding Statistics/i)).toBeInTheDocument();
    expect(screen.getByText(/Interview Statistics/i)).toBeInTheDocument();
    expect(screen.getByText(/Resume Statistics/i)).toBeInTheDocument();
  });
});
