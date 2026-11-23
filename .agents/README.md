# SUNDAWA AI ENGINEERING SKILLS PACK

**Version:** 1.0.0 • **Baseline checked:** 23 November 2026 • **Language:** Indonesian with engineering terms in English.

Repository 12 modular Agent Skills (each a `SKILL.md` + supporting `references/checklist.md`) to standardize UI/UX, BA/SA validation, architecture, code, database, QA, AppSec, ISO 27001 readiness, CI/CD and audit evidence validation.

## Quick start

```bash
python -m pip install -r requirements.txt
python scripts/validate_pack.py
python -m unittest discover -s tests -v
python scripts/validate_artifact.py --schema audit-report --file examples/audit-report.example.json
python scripts/validate_artifact.py --schema test-cases --file examples/test-cases.example.json
python scripts/validate_artifact.py --schema iso-control-assessment --file examples/iso-control-assessment.example.json
python scripts/evaluate_gates.py --profile web --reports examples/audit-report.example.json --out /tmp/sundawa-gate-decision.json
```

Expected: lint/schema tests success; gate evaluator intentionally produces **BLOCK** for example because a single example contains missing mandatory evidence. `examples/` are synthetic fixtures, **not actual audit evidence**.

## Install skill for coding agent

Use the skill-loading configuration supported by the target agent; don't assume every agent supports the same auto-discovery path. For many Agent Skills-compatible agents, copy the whole subdirectory (including `references/`) under their configured skills directory. Keep `standards`, `schemas`, `config`, `governance`, and `scripts` accessible at matching relative paths. **Best default:** mount or copy **this complete repo** into the target workspace so relative references resolve. If only individual `skills/<name>/` folders are copied, update the common-path references before use.

Read the canonical [Agent Skills specification](https://agentskills.io/specification) for format rules and host-specific instructions for discovery. The pack is not self-executing: agents must be configured to load and invoke each skill, and tool access is contextual.

## Skill directory

| Skill | Job | Key references |
|---|---|---|
| `visual-antislop` | Visual consistency and distinct product UI | HCD, SQuaRE, WCAG |
| `ui-ux-auditor` | Heuristic + accessibility inspection | ISO 9241, WCAG 2.2 |
| `requirements-validator` | SRS/BRD quality + RTM | ISO 29148, 12207 |
| `architecture-reviewer` | Architectural views/ADRs and NFRs | ISO 42010, 25010 |
| `clean-code-auditor` | Defect risk and code health | ISO 25010, NIST SSDF |
| `database-auditor` | Integrity, migrations, query performance | ISO 25010, ISO 27001 |
| `bug-hunter` | Repro, root cause, retest | ISO 29119, WSTG |
| `test-case-generator` | Risk-based test design + RTM | ISO 29119, 29148 |
| `security-auditor` | Authorized ASVS/WSTG verification | ASVS 5.0.0, NIST SSDF |
| `iso27001-gap-auditor` | ISMS/SoA/control gap assessment | ISO 27001:2022+Amd1:2024 |
| `cicd-security-auditor` | Pipeline supply chain and release integrity | NIST SSDF, OWASP CI/CD |
| `audit-evidence-validator` | Audit evidence confidence and provenance | ISO 19011:2026 |

## Repository tree

```text
sundawa-ai-engineering-skills-pack/
├── README.md
├── skills/
│   ├── index.json
│   ├── visual-antislop/{SKILL.md,references/checklist.md}
│   ├── ui-ux-auditor/{SKILL.md,references/checklist.md}
│   ├── requirements-validator/{SKILL.md,references/checklist.md}
│   ├── architecture-reviewer/{SKILL.md,references/checklist.md}
│   ├── clean-code-auditor/{SKILL.md,references/checklist.md}
│   ├── database-auditor/{SKILL.md,references/checklist.md}
│   ├── bug-hunter/{SKILL.md,references/checklist.md}
│   ├── test-case-generator/{SKILL.md,references/checklist.md}
│   ├── security-auditor/{SKILL.md,references/checklist.md}
│   ├── iso27001-gap-auditor/{SKILL.md,references/checklist.md}
│   ├── cicd-security-auditor/{SKILL.md,references/checklist.md}
│   └── audit-evidence-validator/{SKILL.md,references/checklist.md}
├── standards/{registry.json,README.md,decision-matrix.md}
├── schemas/{audit-report.schema.json,test-cases.schema.json,
│            iso-control-assessment.schema.json,gate-decision.schema.json}
├── config/quality-gates.json
├── governance/OPERATING-RULES.md
├── examples/*.example.json
├── scripts/{validate_pack.py,validate_artifact.py,evaluate_gates.py}
├── tests/
└── .github/workflows/validate-skills.yml
```

## Run protocol (agent)

1. Choose one or more skills from objective, **never** imply a review was performed solely because skill exists.
2. Collect scope/authorization/project version, standards applicability, explicit inputs and missing evidence.
3. Execute safe, authorized checks. Static review is allowed, but clearly differentiated from run-time execution.
4. Produce a valid schema artifact with `findings`, `evidence`, `limitations`, and `gate_results`.
5. Independent reviewer validates claims and approves decisions.
6. Quality gate evaluation is **fail-closed** on missing critical gates, with manual sign-off for release.

## Profiles

See `config/quality-gates.json`: `prototype`, `web`, `api`, `enterprise`, `regulated`. These are **internal suggested thresholds** to be tailored to a project's risk assessment; they are not requirements lifted verbatim from standards.

## How to use ISO mapping

ISO references indicate the relevant standard and edition, **not a claim of compliance**. Review official licensed texts, client obligations and ISMS scope before mapping detailed clause/control IDs. AI outputs are preliminary evidence analysis and cannot replace a formal management-system audit or accredited certification.

## Rules for keeping this pack fresh

- Review standards and OWASP releases quarterly and at project kickoff; update registry + changelog.
- Version changes to SKILL.md and schema must include test updates and review.
- Evaluate on synthetic vulnerable fixtures and correct fixtures; monitor false positives/false negatives.
- Preserve confidential audit material outside the repository; only opaque evidence references in reports.
- No automatic CI deployment or destructive action generated by this pack.
