/**
 * Configurable welcome-page course details.
 *
 * Values come from frontend environment variables so the application never
 * invents course, instructor, or group member information. Unset values are
 * shown as "Not configured".
 */

const NOT_CONFIGURED = "Not configured";

function readText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function readMembers(value) {
  return readText(value)
    .split(",")
    .map((member) => member.trim())
    .filter(Boolean);
}

export function getCourseInfo() {
  const env = import.meta.env || {};
  const courseName = readText(env.VITE_COURSE_NAME);
  const instructorName = readText(env.VITE_INSTRUCTOR_NAME);
  const groupMembers = readMembers(env.VITE_GROUP_MEMBERS);

  return {
    courseName: courseName || NOT_CONFIGURED,
    instructorName: instructorName || NOT_CONFIGURED,
    groupMembers,
    isConfigured: Boolean(
      courseName || instructorName || groupMembers.length > 0,
    ),
  };
}

export { NOT_CONFIGURED };
