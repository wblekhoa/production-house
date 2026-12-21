#!/usr/bin/env node

import {workspace,trusted} from '../../workspace.mjs';
import {studioOptions} from '../../studio.mjs';
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { compareUnicodeCodePoints } from "./catalog/discover.mjs";
import { sha256FileHex } from "./lib/hash.mjs";
import { writeJsonAtomicCreateOnly } from "./lib/io.mjs";
import { inventoryWorkspace } from "./migration/inventory.mjs";
import { buildMigrationPlan } from "./migration/plan.mjs";
import { createProductionHouseServer } from "./server/server.mjs";
import { buildCatalog } from "./catalog/build.mjs";
import { buildWorkspace, listFeedback, readFeedbackStore, contextPacket, createFeedback } from "./workspace/model.mjs";
import { loadAuditContract, evaluateProduction } from "./audit/verify.mjs";
import { projectAuditState, projectDecisionInbox } from './projector/review-state.mjs';
import { startRun, resumeRun, cancelRun, listRuns, runsRelative } from './runner/run.mjs';
import { loadActionRegistry, RunnerError } from './runner/registry.mjs';
import { nextAction } from './runner/plan.mjs';
import { releaseWriterLockByHand } from './runner/lock.mjs';
import { readQueue, saveAgentOutcome, queueRoot, QUEUE_FILE } from './workspace/feedback-queue.mjs';
import { feedbackPrompt } from './projector/feedback-basket.mjs';

const helpText = `Usage:
  production-house audit [--root <path>] [--write-read-manifest <path>] [--json] [--strict]
  production-house migrate plan --production <id|all> [--root <path>] [--write <path>] [--json]
  production-house serve [--root <path>] [--host 127.0.0.1] [--port <0..65535>]
  production-house list    [--summary | --production <ownerPath|id|slug> [--kind <kind>]] [--root <path>] [--compact]
  production-house verify  --production <ownerPath|id|slug> [--stage <stage>] [--dry-run] [--root <path>] [--compact]
  production-house context --production <ownerPath|id|slug> --item <path|id>
                          [--event <uuid>] [--objective <text>] [--root <path>] [--compact]
  production-house propose --production <ownerPath|id|slug> --item <path|id> --note <text>
                          [--mentions <path,path>] [--responds-to <eventId>] [--root <path>] [--compact]
  production-house run     --production <ownerPath|id|slug> (--action <id> | --next) [--resume] [--dry-run] [--force] [--root <path>] [--compact]
  production-house runs    --production <ownerPath|id|slug> [--release-lock <runId>] [--root <path>] [--compact]
  production-house cancel  --production <ownerPath|id|slug> --run <runId> [--note <text>] [--root <path>] [--compact]
  production-house feedback [--done <id> | --ask <id>] [--note <text>] [--root <path>] [--json]

verify runs the audit contract (shared/video/audit-contract.json) for the
production's recipe: deterministic gates, passport checks and workspace checks,
each scored independently, then BLOCKED / IMPROVE / READY. It records an
audit-receipt on the agent lane so the next agent, or the person watching, can
see the top gap without re-running anything. --dry-run evaluates without writing.

list is how an agent finds anything: with no flags it prints every production and
its status (--summary: one tab-separated line each, the cheap first call); with
--production it prints that production's items, revisions,
findings and current feedback, so the exact paths context and propose need can be
discovered instead of guessed.

context prints one bounded handoff packet on stdout so an agent can read exact
sources, hashes, holds and saved human feedback without the browser. It is
read-only: no generation, no canon promotion, no provider spend.

propose records one revision-bound agent proposal. Every CLI write is the
agent-work principal: it can never emit a review decision, approve anything, or
promote canon, and it is stored awaiting human review. Only the interactive
loopback browser session writes a human decision.

feedback is the owner's queue of notes for the AI ("xử lý góp ý"). With no flags
it prints every note that waits, as one prompt: the facts of each post or video,
what changed since the owner wrote the note, and the command to start from.
--done <id> --note <text> records what was done; --ask <id> --note <text> hands
the note back with a question. Those are the only writes: the CLI can never add,
change or remove a note, and --done on a "Duyệt được" note approves nothing by
itself. Notes are written only in the PH browser session. From a git worktree
the queue of the main checkout is read (the PH server writes there).

run executes one action from shared/video/action-registry.json (argv, no shell)
for the production and writes a run-receipt on the agent lane: argv, input and
output hashes before/after, exit code, duration, log sha256. A step whose
succeeded receipt still matches its files is skipped; --resume walks the action's
prerequisites in order and runs only what is missing; --next picks the action
that fixes verify's nextBest. Paid steps (narrate) run only under an unused owner
spend-approval bound to the exact lines file and a ceiling at or above the
estimate, and are never retried or forced. promote-candidate runs only under the
owner's checkpoint bound to the exact render hash. master has no action.
Exit: 0 succeeded/skipped/dry-run · 1 failed/cancelled · 3 refused by a gate.

runs lists runs (state, receipt, log tail), every action's step state, the writer
lock and unused spend approvals. A writer lock is never reclaimed automatically;
--release-lock moves a dead holder's lock into its run directory.

cancel records a run-cancel on the agent lane and stops the run's process.
`;

export class CliArgumentError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "CliArgumentError";
    this.code = code;
  }
}

function parseFlags(tokens, allowedValues, allowedBooleans) {
  const flags = {};
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith("--")) {
      throw new CliArgumentError("CLI_POSITIONAL_UNEXPECTED", `Unexpected positional argument: ${token}`);
    }
    const name = token.slice(2);
    if (Object.hasOwn(flags, name)) {
      throw new CliArgumentError("CLI_FLAG_DUPLICATE", `Flag --${name} may be provided only once.`);
    }
    if (allowedBooleans.has(name)) {
      flags[name] = true;
      continue;
    }
    if (!allowedValues.has(name)) {
      throw new CliArgumentError("CLI_FLAG_UNKNOWN", `Unsupported flag for this command: --${name}`);
    }
    const value = tokens[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new CliArgumentError("CLI_FLAG_VALUE_REQUIRED", `Flag --${name} requires a value.`);
    }
    flags[name] = value;
    index += 1;
  }
  return flags;
}

export function parseCliArguments(argv) {
  if (!Array.isArray(argv)) throw new TypeError("argv must be an array.");
  if (argv.length === 1 && ["--help", "-h"].includes(argv[0])) {
    return { command: "help", flags: {} };
  }
  if (argv[0] === "audit") {
    return {
      command: "audit",
      flags: parseFlags(
        argv.slice(1),
        new Set(["root", "write-read-manifest"]),
        new Set(["json", "strict"]),
      ),
    };
  }
  if (argv[0] === "migrate" && argv[1] === "plan") {
    return {
      command: "migrate-plan",
      flags: parseFlags(
        argv.slice(2),
        new Set(["production", "root", "write"]),
        new Set(["json"]),
      ),
    };
  }
  if (argv[0] === "serve") {
    return {
      command: "serve",
      flags: parseFlags(argv.slice(1), new Set(["root", "host", "port"]), new Set()),
    };
  }
  if (argv[0] === "context") {
    return {
      command: "context",
      flags: parseFlags(
        argv.slice(1),
        new Set(["production", "item", "event", "objective", "root"]),
        new Set(["compact"]),
      ),
    };
  }
  if (argv[0] === "list") {
    return {
      command: "list",
      flags: parseFlags(argv.slice(1), new Set(["production", "kind", "root"]), new Set(["compact", "summary"])),
    };
  }
  if (argv[0] === "verify") {
    return {
      command: "verify",
      flags: parseFlags(argv.slice(1), new Set(["production", "stage", "root"]), new Set(["compact", "dry-run"])),
    };
  }
  if (argv[0] === "run") {
    return { command: "run", flags: parseFlags(argv.slice(1), new Set(["production", "action", "root"]), new Set(["next", "resume", "dry-run", "force", "compact"])) };
  }
  if (argv[0] === "runs") {
    return { command: "runs", flags: parseFlags(argv.slice(1), new Set(["production", "release-lock", "root"]), new Set(["compact"])) };
  }
  if (argv[0] === "cancel") {
    return { command: "cancel", flags: parseFlags(argv.slice(1), new Set(["production", "run", "note", "root"]), new Set(["compact"])) };
  }
  if (argv[0] === "feedback") {
    return { command: "feedback", flags: parseFlags(argv.slice(1), new Set(["done", "ask", "note", "root"]), new Set(["json"])) };
  }
  if (argv[0] === "propose") {
    return {
      command: "propose",
      flags: parseFlags(
        argv.slice(1),
        new Set(["production", "item", "note", "mentions", "responds-to", "root"]),
        new Set(["compact"]),
      ),
    };
  }
  const command = argv.length === 0 ? "(missing)" : argv.join(" ");
  throw new CliArgumentError(
    "CLI_COMMAND_UNSUPPORTED",
    `Unsupported command: ${command}. Use --help for the Wave 0-1 read-only commands.`,
  );
}

function isContained(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function realDirectory(directoryPath, code, label) {
  let stat;
  try {
    stat = fs.lstatSync(directoryPath);
  } catch (error) {
    throw new CliArgumentError(code, `${label} must be an existing real directory: ${directoryPath}`, { cause: error });
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new CliArgumentError(code, `${label} must be an existing real directory: ${directoryPath}`);
  }
  return fs.realpathSync(directoryPath);
}

function resolveWriteTarget({ root, requestedPath, allowTemporary }) {
  if (typeof requestedPath !== "string" || requestedPath.length === 0 || requestedPath.includes("\0")) {
    throw new CliArgumentError("CLI_WRITE_PATH_INVALID", "Write target must be a non-empty path.");
  }
  const targetPath = path.isAbsolute(requestedPath)
    ? path.normalize(requestedPath)
    : path.resolve(root, requestedPath);
  const evidenceRoot = realDirectory(
    path.join(root, "docs", "superpowers", "plans", "evidence"),
    "CLI_EVIDENCE_ROOT_INVALID",
    "Evidence directory",
  );
  const lexicalEvidenceRoot = path.join(root, "docs", "superpowers", "plans", "evidence");

  if (isContained(lexicalEvidenceRoot, targetPath)) {
    const realParent = realDirectory(path.dirname(targetPath), "CLI_WRITE_PARENT_MISSING", "Write parent");
    if (realParent !== evidenceRoot) {
      throw new CliArgumentError(
        "CLI_WRITE_PARENT_FORBIDDEN",
        "Write target parent must be the existing real docs/superpowers/plans/evidence directory.",
      );
    }
    return { targetPath, allowedRoot: evidenceRoot };
  }

  if (allowTemporary) {
    const realParent = realDirectory(path.dirname(targetPath), "CLI_WRITE_PARENT_MISSING", "Write parent");
    return { targetPath, allowedRoot: realParent };
  }

  throw new CliArgumentError(
    "CLI_WRITE_OUTSIDE_EVIDENCE",
    "Migration plans may be written only to the existing real docs/superpowers/plans/evidence directory.",
  );
}

function writeJsonLine(stream, value) {
  stream.write(`${JSON.stringify(value, null, 2)}\n`);
}

function readManifest(inventory) {
  return inventory.inputs
    .map(({ path: inputPath, kind, sha256 }) => ({ path: inputPath, kind, sha256 }))
    .sort((left, right) => compareUnicodeCodePoints(left.path, right.path));
}

function publishCreateOnly({ root, requestedPath, value, allowTemporary = false }) {
  const { targetPath, allowedRoot } = resolveWriteTarget({ root, requestedPath, allowTemporary });
  writeJsonAtomicCreateOnly({
    workspaceRoot: root,
    allowedRoot,
    filePath: targetPath,
    value,
  });
  return { targetPath, sha256: sha256FileHex(targetPath) };
}

// Media Studio's publish routes, mounted in PH for every video (decision 2026-11-10). Loaded only for serve.
async function loadPublishStudio() { return null; }

export async function runCli({
  argv = process.argv.slice(2),
  stdout = process.stdout,
  stderr = process.stderr,
  workspaceRoot = workspace(),
  serverFactory = createProductionHouseServer,
  publishStudioLoader = loadPublishStudio,
} = {}) {
  try {
    const parsed = parseCliArguments(argv);
    if (parsed.command === "help") {
      stdout.write(helpText);
      return 0;
    }

    const invocationRoot = fs.realpathSync(workspaceRoot);
    const root = parsed.flags.root === undefined
      ? invocationRoot
      : fs.realpathSync(path.isAbsolute(parsed.flags.root)
        ? parsed.flags.root
        : path.resolve(invocationRoot, parsed.flags.root));

    if (root!==invocationRoot) throw new CliArgumentError("CLI_ROOT_INVALID", "Select the data folder via PH_DATA_DIR or ph.mjs use.");
    if (parsed.command === "serve") {
      const host = parsed.flags.host ?? "127.0.0.1";
      if (host !== "127.0.0.1") {
        throw new CliArgumentError(
          "CLI_SERVE_HOST_FORBIDDEN",
          "Production House Wave 1 is loopback-only; --host must be 127.0.0.1.",
        );
      }
      const rawPort = parsed.flags.port ?? "0";
      if (!/^(?:0|[1-9][0-9]*)$/u.test(rawPort)) {
        throw new CliArgumentError("CLI_SERVE_PORT_INVALID", "--port must be an integer from 0 through 65535.");
      }
      const port = Number(rawPort);
      if (!Number.isSafeInteger(port) || port > 65_535) {
        throw new CliArgumentError("CLI_SERVE_PORT_INVALID", "--port must be an integer from 0 through 65535.");
      }
      const server = serverFactory({ workspaceRoot: root, host, port, publishStudio: await publishStudioLoader(), ...await studioOptions(root) });
      try {
        const address = await server.listen();
        stdout.write(`http://${address.address}:${address.port}/production-house\n`);
      } catch (error) {
        await server.close().catch(() => {});
        throw error;
      }
      return 0;
    }

    // The owner's notes for the AI (MF-PUB-051). The agent lane reads the queue and records outcomes, nothing else.
    if (parsed.command === "feedback") {
      const { done, ask, note } = parsed.flags;
      if (done !== undefined && ask !== undefined) throw new CliArgumentError("CLI_FEEDBACK_ONE_OUTCOME", "Use --done or --ask, not both.");
      if ((done ?? ask) === undefined && note !== undefined) throw new CliArgumentError("CLI_FEEDBACK_NOTE_SCOPE", "--note belongs to --done <id> or --ask <id>.");
      // A linked worktree has its own copy of the file; the queue the owner writes is in the main checkout.
      const queueAt = parsed.flags.root === undefined && trusted(root) ? queueRoot(root) : root;
      // A PH server started in this worktree saves into the worktree's own file, which this command does not read.
      if (queueAt !== root) { try { if (fs.statSync(path.join(root, QUEUE_FILE)).size) stderr.write(`note: this worktree has its own queue file (${QUEUE_FILE}), written by a PH server started here. This command reads the main checkout's; pass --root . for the worktree's.\n`); } catch { /* no file here: nothing to say */ } }
      if ((done ?? ask) !== undefined) {
        let saved;
        try { saved = saveAgentOutcome(queueAt, { id: done ?? ask, state: done !== undefined ? "handled" : "needs-owner", report: note }); }
        catch (error) { throw new CliArgumentError(`CLI_FEEDBACK_${String(error?.code ?? "failed").toUpperCase()}`, error?.message ?? "The outcome was not recorded."); }
        // The owner may remove or rewrite the note between the write and the read back: the outcome is in the file, the note is not live.
        if (!saved) stdout.write(parsed.flags.json ? "null\n" : "Recorded, but the owner removed or rewrote this note meanwhile.\n");
        else if (parsed.flags.json) stdout.write(`${JSON.stringify(saved)}\n`);
        else stdout.write(`Recorded: ${saved.id} is now "${saved.state}" (${saved.subject.title}).\n`);
        return 0;
      }
      const queue = readQueue(queueAt);
      if (parsed.flags.json) { stdout.write(`${JSON.stringify({ root: queueAt, ...queue })}\n`); return 0; }
      const open = queue.notes.filter(n => n.state === "open");
      stdout.write(`# Hàng đợi góp ý: ${path.join(queueAt, queue.file)}\n# ${queue.counts.open} chờ AI · ${queue.counts["needs-owner"]} chờ chủ trả lời · ${queue.counts.handled} đã xử lý${queue.rejected ? ` · ${queue.rejected} dòng không đọc được` : ""}\n\n`);
      stdout.write(open.length ? feedbackPrompt(open) : "Không có góp ý nào chờ AI.\n");
      return 0;
    }

    // Discovery with no arguments: an agent that knows nothing must still be able to start.
    if (parsed.command === "list" && parsed.flags.production === undefined) {
      const catalog = buildCatalog({ workspaceRoot: root, generatedAt: new Date().toISOString() });
      const value = {
        schemaVersion: 1,
        productions: catalog.productions.map(({ productionId, ownerPath, slug, title, status, engine, classification, findings }) => ({
          productionId, ownerPath, slug, title: title ?? null, status: status ?? null, engine: engine ?? null,
          classification: classification ?? null, findings: (findings ?? []).length,
        })),
      };
      // MF-REVIEW-011: one line per production is enough to pick the selector; the JSON costs an agent ~3x more.
      if (parsed.flags.summary) {
        stdout.write("# ownerPath\tstatus\tengine\tfindings\ttitle\n");
        for (const p of value.productions) stdout.write(`${p.ownerPath}\t${p.status ?? "-"}\t${p.engine ?? "-"}\t${p.findings}\t${(p.title ?? "").replace(/\s+/gu, " ")}\n`);
      } else if (parsed.flags.compact) stdout.write(`${JSON.stringify(value)}\n`);
      else writeJsonLine(stdout, value);
      return 0;
    }

    if (parsed.command === "list" && parsed.flags.summary) {
      throw new CliArgumentError("CLI_LIST_SUMMARY_SCOPE", "--summary lists every production; drop --production, or drop --summary to see one production's items.");
    }

    if (["list", "verify", "context", "propose", "run", "runs", "cancel"].includes(parsed.command)) {
      const needed = { propose: ["production", "item", "note"], context: ["production", "item"], list: ["production"], verify: ["production"], run: ["production"], runs: ["production"], cancel: ["production", "run"] }[parsed.command];
      for (const required of needed) {
        if (parsed.flags[required] === undefined) {
          throw new CliArgumentError(
            "CLI_CONTEXT_FLAG_REQUIRED",
            `--${required} is required for ${parsed.command}; use an exact owner path, id or slug, and an owner-relative file path or item id.`,
          );
        }
      }
      const catalog = buildCatalog({ workspaceRoot: root, generatedAt: new Date().toISOString() });
      const selector = parsed.flags.production;
      const productions = catalog.productions.filter(
        ({ productionId, ownerPath, slug }) => productionId === selector || ownerPath === selector || slug === selector,
      );
      if (productions.length !== 1) {
        throw new CliArgumentError(
          "CLI_CONTEXT_PRODUCTION_UNRESOLVED",
          productions.length === 0
            ? `No production matches ${selector}. Use an exact owner path, production id or slug from production-house list.`
            : `${selector} matches ${productions.length} productions; use the exact owner path.`,
        );
      }
      const workspace = buildWorkspace({ workspaceRoot: root, production: productions[0] });

      if (parsed.command === "list") {
        const store = readFeedbackStore({ workspaceRoot: root, workspace });
        const counts = {};
        for (const { kind } of workspace.items) counts[kind] = (counts[kind] ?? 0) + 1;
        const wanted = parsed.flags.kind;
        const value = {
          schemaVersion: 1, authoritative: false,
          ownerPath: workspace.production.ownerPath,
          inputHash: workspace.inputHash,
          recipe: workspace.recipe.id,
          counts,
          stale: workspace.items.filter(({ status }) => status === 'stale').length,
          findings: workspace.findings,
          holds: workspace.constraints.holds ?? [],
          feedback: {
            total: store.total, truncated: store.truncated, rejected: store.rejected,
            current: store.events.filter(({ stale }) => !stale).map(({ id, actor, kind, decision, itemId, note, respondsTo }) => ({
              id, actor: actor ?? 'local-review-session', kind: kind ?? 'human-review', decision: decision ?? null,
              itemPath: workspace.items.find(i => i.id === itemId)?.path ?? null, note, respondsTo: respondsTo ?? null,
            })),
          },
          audit: projectAuditState({ recipe: workspace.recipe, eventStore: store }),
          decisionInbox: projectDecisionInbox({ items: workspace.items, eventStore: store }),
          // Paths, because that is what context and propose take.
          items: workspace.items
            .filter(({ kind }) => wanted === undefined || kind === wanted)
            .map(({ id, kind, path: itemPath, status, sha256, title }) => ({ id, kind, path: itemPath, status, sha256, title })),
        };
        if (parsed.flags.compact) stdout.write(`${JSON.stringify(value)}\n`);
        else writeJsonLine(stdout, value);
        return 0;
      }

      const emit = value => {
        if (parsed.flags.compact) stdout.write(`${JSON.stringify(value)}\n`);
        else writeJsonLine(stdout, value);
      };
      if (["run", "runs", "cancel"].includes(parsed.command)) {
        const production = productions[0];
        try {
          if (parsed.command === "runs") {
            if (parsed.flags["release-lock"] !== undefined) {
              const holder = releaseWriterLockByHand(path.join(root, production.ownerPath, runsRelative), parsed.flags["release-lock"]);
              emit({ released: true, holder });
              return 0;
            }
            emit({ schemaVersion: 1, authoritative: false, ...listRuns({ workspaceRoot: root, production }) });
            return 0;
          }
          if (parsed.command === "cancel") {
            emit(cancelRun({ workspaceRoot: root, production, runId: parsed.flags.run, principal: "agent-work", note: parsed.flags.note ?? "" }));
            return 0;
          }
          if ((parsed.flags.action === undefined) === !parsed.flags.next) {
            throw new CliArgumentError("CLI_RUN_TARGET", "run takes exactly one of --action <id> or --next.");
          }
          let actionId = parsed.flags.action;
          let next = null;
          if (parsed.flags.next) {
            const contract = loadAuditContract(root);
            const ownerDir = path.join(root, workspace.production.ownerPath);
            const passport = JSON.parse(fs.readFileSync(path.join(ownerDir, "video.json"), "utf8"));
            const store = readFeedbackStore({ workspaceRoot: root, workspace });
            const audit = evaluateProduction({ workspaceRoot: root, workspace, eventStore: store, passport, contract });
            next = { status: audit.status, ...nextAction({ registry: loadActionRegistry(root), audit, passport, ownerDir, events: store.events }) };
            if (!next.actionId) { emit({ next }); return 0; }
            actionId = next.actionId;
          }
          if (parsed.flags.resume && !parsed.flags["dry-run"]) {
            const outcome = await resumeRun({ workspaceRoot: root, production, actionId });
            emit({ next, ...outcome });
            return outcome.completed ? 0 : outcome.steps.at(-1)?.refused ? 3 : 1;
          }
          const outcome = await startRun({ workspaceRoot: root, production, actionId, dryRun: Boolean(parsed.flags["dry-run"]), force: Boolean(parsed.flags.force) });
          emit({ next, ...outcome });
          return outcome.skipped || outcome.dryRun || outcome.status === "succeeded" ? 0 : 1;
        } catch (error) {
          if (!(error instanceof RunnerError)) throw error;
          emit({ refused: error.code, message: error.message, ...error.details });
          return 3;
        }
      }

      if (parsed.command === "verify") {
        const contract = loadAuditContract(root);
        const passport = JSON.parse(fs.readFileSync(path.join(root, workspace.production.ownerPath, "video.json"), "utf8"));
        const store = readFeedbackStore({ workspaceRoot: root, workspace });
        const audit = evaluateProduction({ workspaceRoot: root, workspace, eventStore: store, passport, contract, stage: parsed.flags.stage ?? null });
        let receipt = null;
        if (!parsed.flags["dry-run"]) {
          const event = createFeedback({
            workspaceRoot: root, workspace, principal: "agent-work",
            input: { eventId: crypto.randomUUID(), itemId: null, itemHash: null, inputHash: workspace.inputHash, note: `${audit.status} · ${audit.counts.gaps} gap · next: ${audit.nextBest?.id ?? "none"}`, mentions: [], audit },
          });
          receipt = { id: event.id, createdAt: event.createdAt };
        }
        const value = { ...audit, receipt };
        if (parsed.flags.compact) stdout.write(`${JSON.stringify(value)}\n`);
        else writeJsonLine(stdout, value);
        return 0;
      }

      // Path first: an agent knows the file it is working on, not the derived item id.
      const resolveItem = wanted => workspace.items.find(({ path: itemPath }) => itemPath === wanted)
        ?? workspace.items.find(({ id }) => id === wanted)
        ?? workspace.items.find(({ logicalId }) => logicalId === wanted);
      const item = resolveItem(parsed.flags.item);
      if (!item) {
        throw new CliArgumentError(
          "CLI_CONTEXT_ITEM_UNKNOWN",
          `No workspace item matches ${parsed.flags.item} in ${productions[0].ownerPath}.`,
        );
      }

      if (parsed.command === "propose") {
        const mentions = (parsed.flags.mentions ?? "").split(",").map(value => value.trim()).filter(Boolean).map(value => {
          const target = resolveItem(value);
          if (!target) throw new CliArgumentError("CLI_PROPOSE_MENTION_UNKNOWN", `No workspace item matches mention ${value}.`);
          return target.id;
        });
        // Every CLI write is the agent principal. The payload cannot nominate another one.
        const event = createFeedback({
          workspaceRoot: root,
          workspace,
          principal: "agent-work",
          input: { eventId: crypto.randomUUID(), itemId: item.id, itemHash: item.sha256, inputHash: workspace.inputHash, note: parsed.flags.note, mentions, respondsTo: parsed.flags["responds-to"] ?? null },
        });
        if (parsed.flags.compact) stdout.write(`${JSON.stringify(event)}\n`);
        else writeJsonLine(stdout, event);
        return 0;
      }

      let feedback = null;
      const savedEvents = listFeedback({ workspaceRoot: root, workspace });
      if (parsed.flags.event !== undefined) {
        feedback = savedEvents.find(({ id }) => id === parsed.flags.event) ?? null;
        if (!feedback) {
          throw new CliArgumentError("CLI_CONTEXT_EVENT_UNKNOWN", `No saved feedback event ${parsed.flags.event} in ${productions[0].ownerPath}.`);
        }
      }
      const packet = contextPacket(workspace, item.id, feedback?.note ?? parsed.flags.objective ?? undefined, feedback, savedEvents);
      if (parsed.flags.compact) stdout.write(`${JSON.stringify(packet)}\n`);
      else writeJsonLine(stdout, packet);
      return 0;
    }

    if (parsed.command === "audit") {
      const inventory = inventoryWorkspace({ workspaceRoot: root });
      const manifest = readManifest(inventory);
      if (parsed.flags["write-read-manifest"] !== undefined) {
        const receipt = publishCreateOnly({
          root,
          requestedPath: parsed.flags["write-read-manifest"],
          value: manifest,
          allowTemporary: true,
        });
        stdout.write(
          `wrote ${receipt.targetPath} · ${inventory.productions.length} productions · ${manifest.length} inputs · ${inventory.findings.length} findings · sha256 ${receipt.sha256}\n`,
        );
      } else if (parsed.flags.json) {
        writeJsonLine(stdout, manifest);
      } else {
        stdout.write(
          `Production House audit: ${inventory.productions.length} productions · ${manifest.length} inputs · ${inventory.findings.length} findings\n`,
        );
      }
      return parsed.flags.strict && inventory.findings.some(({ blocking }) => blocking) ? 1 : 0;
    }

    if (parsed.flags.production === undefined) {
      throw new CliArgumentError(
        "CLI_PRODUCTION_REQUIRED",
        "--production is required; use an exact production id or explicit all.",
      );
    }
    const inventory = inventoryWorkspace({ workspaceRoot: root });
    const plan = buildMigrationPlan({
      inventory,
      productionSelector: parsed.flags.production,
      generatedAt: new Date().toISOString(),
    });
    if (parsed.flags.write !== undefined) {
      const receipt = publishCreateOnly({ root, requestedPath: parsed.flags.write, value: plan });
      stdout.write(
        `wrote ${receipt.targetPath} · ${plan.actions.length} non-executable actions · ${plan.findings.length} findings · sha256 ${receipt.sha256}\n`,
      );
    } else if (parsed.flags.json) {
      writeJsonLine(stdout, plan);
    } else {
      stdout.write(
        `Migration plan: ${plan.actions.length} non-executable actions · ${plan.findings.length} findings\n`,
      );
    }
    return 0;
  } catch (error) {
    stderr.write(`error: ${error?.message ?? String(error)}\n`);
    return 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runCli();
}
