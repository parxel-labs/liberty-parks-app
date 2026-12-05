import { spawnSync } from "node:child_process";

function git(args, inherit = false) {
  const result = spawnSync("git", args, {
    encoding: "utf8",
    shell: false,
    stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    const message = `${result.stderr || ""}${result.stdout || ""}`.trim();
    if (message) console.error(message);
    process.exit(result.status || 1);
  }

  return (result.stdout || "").trim();
}

const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);

if (branch === "HEAD") {
  console.error("This checkout is not on a branch. Sync does not switch the checkout to main.");
  process.exit(1);
}

const upstreamResult = spawnSync("git", ["rev-parse", "--abbrev-ref", "@{upstream}"], {
  encoding: "utf8",
  shell: false,
  stdio: ["ignore", "pipe", "pipe"],
});

if (upstreamResult.status !== 0) {
  console.error(`Branch ${branch} has no upstream. Sync does not switch the checkout to main.`);
  process.exit(1);
}

const upstream = upstreamResult.stdout.trim();
const remote = git(["config", "--get", `branch.${branch}.remote`]);

git(["fetch", remote], true);

const sha = git(["rev-parse", upstream]);
const subject = git(["log", "-1", "--format=%s", upstream]);

console.log(`Branch ${branch}`);
console.log(`Updating tracked files to ${upstream} at ${sha.slice(0, 7)} ${subject}`);

git(["reset", "--hard", upstream], true);
