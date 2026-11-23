# Deliverable 3 Documentation Pack

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System  
**Group:** SE-3B

## Files

1. `architecture.md` — system architecture, components, workflows, data model, security, testing and deployment.
2. `ADRs.md` — five accepted architectural decision records.
3. `AGENTS.md` — repository and coding-agent instructions.
4. `PRD.md` — consolidated requirements with traceability between the original client-validated baseline, TA feedback additions and group-designed classroom functionality.
5. `AI_VALIDATION.md` — AI-assisted architecture review record, refinement summary and remaining evidence requirements.
6. `CONTRIBUTION_LOG.md` — agreed responsibility allocation and shared group contributions.

## Review and completion notes

- The documents describe the group's agreed intended design. They do not prove that the system has been implemented, tested, deployed or performance-verified.
- The contribution allocation should be confirmed by all three members. Add real Git commits, meeting notes or dates only where available and required.
- An architecture review was performed in the current ChatGPT conversation and recorded in `AI_VALIDATION.md`. This was not a separate fresh AI workspace. If the instructor explicitly requires a fresh independent workspace, the group must still run that separate exercise and attach genuine screenshots/exports.
- Compare the PRD traceability mapping with the original client-validated PRD and actual TA feedback notes before final submission.
- Review the instructor's exact submission instructions and ensure all required evidence is included.

## Development planning and evidence

- `plan.md` — living vertical-slice development plan and initial roadmap.
- `plan-history/plan-v01.md` — initial pre-S01 plan snapshot; retain it as a
  historical record and create a new versioned snapshot for meaningful plan
  changes.
- `plan-history/plan-v13.md` — S07 release implementation and verification
  snapshot; keep earlier plan versions unchanged.
- `workflow-evidence.md` — AI-native workflow records through S07, including
  implementation iterations, decisions, reviewer status and branch evidence.
- `testing-evidence.md` — executed test evidence through S07, including
  PostgreSQL integration results and limitations.

## Local workspace setup

The repository root `README.md` contains Windows/PowerShell setup
instructions, Gemini API-key/model guidance, privacy notes, database
migration steps and commands for running both applications.
`.vscode/tasks.json` provides VS Code tasks for installing dependencies,
applying migrations and starting
the frontend/backend together. Do not commit `backend/.env` or other local
secrets.

S05 and S06 are implemented and S07 implementation and automated
verification are complete on `s07-Final-Results-and-Release`. S07 adds
teacher-controlled assignment result release and student-only final result
visibility. The S07 implementation is not merged; human review and merge
approval remain pending. Refer to `plan.md`, `workflow-evidence.md` and
`testing-evidence.md` for acceptance criteria, review state and actual
evidence.
