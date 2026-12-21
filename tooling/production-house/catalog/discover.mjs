import fs from "node:fs";
import path from "node:path";

const SKIPPED_DIRECTORIES = new Set([
  "_archive",
  "footage",
  "node_modules",
  "output",
  "voice",
]);

export function compareUnicodeCodePoints(left, right) {
  const leftIterator = left[Symbol.iterator]();
  const rightIterator = right[Symbol.iterator]();

  while (true) {
    const leftStep = leftIterator.next();
    const rightStep = rightIterator.next();
    if (leftStep.done || rightStep.done) {
      if (leftStep.done && rightStep.done) return 0;
      return leftStep.done ? -1 : 1;
    }
    const difference = leftStep.value.codePointAt(0) - rightStep.value.codePointAt(0);
    if (difference !== 0) return difference;
  }
}

function repositoryPath(workspaceRoot, absolutePath) {
  return path.relative(workspaceRoot, absolutePath).split(path.sep).join("/");
}

function isOutside(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function isSkippedDirectory(name) {
  return name.startsWith(".") || SKIPPED_DIRECTORIES.has(name);
}

export function discoverVideoPassports({ workspaceRoot }) {
  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  const projectsPath = path.join(realWorkspaceRoot, "projects");

  let projectsStat;
  try {
    projectsStat = fs.lstatSync(projectsPath);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
  if (projectsStat.isSymbolicLink() || !projectsStat.isDirectory()) return [];

  const realProjectsPath = fs.realpathSync(projectsPath);
  if (isOutside(realWorkspaceRoot, realProjectsPath)) return [];
  const descriptors = [];

  const visit = (directoryPath) => {
    const directoryStat = fs.lstatSync(directoryPath);
    if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) return;

    const realDirectoryPath = fs.realpathSync(directoryPath);
    if (isOutside(realProjectsPath, realDirectoryPath)) return;

    const directPassportPath = path.join(directoryPath, "video.json");
    try {
      const passportStat = fs.lstatSync(directPassportPath);
      if (!passportStat.isSymbolicLink() && passportStat.isFile()) {
        const realPassportPath = fs.realpathSync(directPassportPath);
        if (!isOutside(realProjectsPath, realPassportPath)) {
          descriptors.push({
            ownerPath: repositoryPath(realWorkspaceRoot, realDirectoryPath),
            passportPath: repositoryPath(realWorkspaceRoot, realPassportPath),
          });
          return;
        }
      }
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }

    const names = fs.readdirSync(directoryPath).sort(compareUnicodeCodePoints);
    for (const name of names) {
      if (isSkippedDirectory(name)) continue;
      const childPath = path.join(directoryPath, name);
      const childStat = fs.lstatSync(childPath);
      if (childStat.isSymbolicLink() || !childStat.isDirectory()) continue;
      visit(childPath);
    }
  };

  visit(projectsPath);
  return descriptors.sort((left, right) => {
    const ownerOrder = compareUnicodeCodePoints(left.ownerPath, right.ownerPath);
    return ownerOrder === 0
      ? compareUnicodeCodePoints(left.passportPath, right.passportPath)
      : ownerOrder;
  });
}
