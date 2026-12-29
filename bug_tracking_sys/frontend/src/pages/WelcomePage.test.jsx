import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App.jsx";
import { getCourseInfo, NOT_CONFIGURED } from "../config/projectInfo.js";
import { BASE_URL, jsonResponse, mockApi } from "../test/apiMocks.js";

const HEALTH_PAYLOAD = {
  status: "ok",
  service: "bug-tracking-system-api",
  api_version: "v1",
  timestamp: "2026-12-18T10:15:00+00:00",
  message: "Backend and database are healthy.",
  database: { status: "ok", engine: "postgresql" },
};

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
  vi.stubEnv("VITE_COURSE_NAME", "");
  vi.stubEnv("VITE_INSTRUCTOR_NAME", "");
  vi.stubEnv("VITE_GROUP_MEMBERS", "");
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderHome() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <App />
    </MemoryRouter>,
  );
}

describe("Welcome page course information", () => {
  it("shows 'Not configured' for unset course, instructor, and group details", async () => {
    const fetchMock = mockApi({ "GET health/": jsonResponse(HEALTH_PAYLOAD) });

    renderHome();

    const courseSection = await screen.findByRole("region", { name: "Course Information" });
    expect(within(courseSection).getByText("Course name")).toBeInTheDocument();
    expect(within(courseSection).getByText("Instructor name")).toBeInTheDocument();
    expect(within(courseSection).getByText("Group members")).toBeInTheDocument();
    expect(within(courseSection).getAllByText(NOT_CONFIGURED)).toHaveLength(3);

    expect(within(courseSection).queryByRole("list")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/health/`);
  });

  it("shows configured course, instructor, and group member values", async () => {
    vi.stubEnv("VITE_COURSE_NAME", "Software Engineering");
    vi.stubEnv("VITE_INSTRUCTOR_NAME", "Dr. Ada Lovelace");
    vi.stubEnv("VITE_GROUP_MEMBERS", "Alice, Bob,  Charlie ");
    mockApi({ "GET health/": jsonResponse(HEALTH_PAYLOAD) });

    renderHome();

    const courseSection = await screen.findByRole("region", { name: "Course Information" });
    expect(within(courseSection).getByText("Software Engineering")).toBeInTheDocument();
    expect(within(courseSection).getByText("Dr. Ada Lovelace")).toBeInTheDocument();
    expect(within(courseSection).queryByText(NOT_CONFIGURED)).not.toBeInTheDocument();

    const members = within(courseSection).getByRole("list");
    const items = within(members).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Alice", "Bob", "Charlie"]);
  });

  it("parses course configuration via getCourseInfo and ignores blank entries", () => {
    expect(getCourseInfo()).toMatchObject({
      courseName: NOT_CONFIGURED,
      instructorName: NOT_CONFIGURED,
      groupMembers: [],
      isConfigured: false,
    });

    vi.stubEnv("VITE_COURSE_NAME", "  Software Testing  ");
    vi.stubEnv("VITE_INSTRUCTOR_NAME", "   ");
    vi.stubEnv("VITE_GROUP_MEMBERS", " Alice , , Bob , ");
    expect(getCourseInfo()).toEqual({
      courseName: "Software Testing",
      instructorName: NOT_CONFIGURED,
      groupMembers: ["Alice", "Bob"],
      isConfigured: true,
    });
  });
});

describe("Welcome page informational pop-ups", () => {
  it("opens and closes the Features and About Project dialogs", async () => {
    mockApi({ "GET health/": jsonResponse(HEALTH_PAYLOAD) });
    const user = userEvent.setup();

    renderHome();
    await screen.findByRole("region", { name: "Course Information" });

    await user.click(screen.getByRole("button", { name: "Features" }));
    const featuresDialog = screen.getByRole("dialog", { name: "System Features" });
    expect(
      within(featuresDialog).getByText(
        /Role-based bug reporting, assignment, and verification workflow\./i,
      ),
    ).toBeInTheDocument();
    expect(
      within(featuresDialog).getByText(
        /Automated static analysis of uploaded Python files with Pylint, Pyflakes, and Bandit\./i,
      ),
    ).toBeInTheDocument();
    expect(
      within(featuresDialog).getByText(
        /Secure session authentication with five roles: Tester, Developer, Team Lead, Manager, and Administrator\./i,
      ),
    ).toBeInTheDocument();

    await user.click(within(featuresDialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "About Project" }));
    const aboutDialog = screen.getByRole("dialog", { name: "About Project" });
    expect(within(aboutDialog).getByText(/five roles/i)).toBeInTheDocument();
    expect(within(aboutDialog).getByText(/Static analysis is an assistance tool/i)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes a dialog when the backdrop is clicked", async () => {
    mockApi({ "GET health/": jsonResponse(HEALTH_PAYLOAD) });
    const user = userEvent.setup();

    renderHome();
    await screen.findByRole("region", { name: "Course Information" });

    await user.click(screen.getByRole("button", { name: "Features" }));
    const dialog = screen.getByRole("dialog", { name: "System Features" });
    const backdrop = dialog.parentElement;
    await user.click(backdrop);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the login entry point from the welcome page", async () => {
    mockApi({ "GET health/": jsonResponse(HEALTH_PAYLOAD) });

    renderHome();

    await screen.findByRole("region", { name: "Course Information" });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
  });
});
