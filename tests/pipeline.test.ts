import { strict as assert } from "node:assert";
import { test } from "node:test";
import { csvCell, localDate, isFollowUpDue } from "../lib/pipeline";
test("CSV escapes commas, quotes and spreadsheet formulas", () => {
  assert.equal(csvCell('Hello, "world"'), '"Hello, ""world"""');
  assert.equal(csvCell("=1+1"), "\"'=1+1\"");
  assert.equal(csvCell("  @SUM(A1)"), "\"'  @SUM(A1)\"");
  assert.equal(csvCell("normal"), '"normal"');
});
test("follow-ups include today and overdue dates, not confirmed leads", () => {
  assert.equal(localDate(new Date(2026,11,8)), "2026-12-08");
  assert.equal(isFollowUpDue("2026-12-08","Contacted","2026-12-08"),true);
  assert.equal(isFollowUpDue("2026-12-07","Confirmed","2026-12-08"),false);
  assert.equal(isFollowUpDue("2026-12-09","Contacted","2026-12-08"),false);
  assert.equal(isFollowUpDue(undefined,"Shortlisted","2026-12-08"),false);
});
