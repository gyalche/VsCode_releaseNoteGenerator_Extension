import * as vscode from "vscode";
import * as path from "path";
import { promises as fs } from "fs";

export function activate(context: vscode.ExtensionContext) {
  console.log('Extension "release-notes-generator" is now active.');

  const disposable = vscode.commands.registerCommand(
    "release-notes-generator.generate",
    async () => {
      try {
        // 1. Ensure we have an open workspace
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
          vscode.window.showErrorMessage(
            "No workspace folder is open. Please open a project folder first."
          );
          return;
        }

        // If there are multiple, just use the first one for now
        const rootUri = workspaceFolders[0].uri;
        const rootPath = rootUri.fsPath;

        // 2. Ask user for required info

        // 2.1 Version
        const version = await vscode.window.showInputBox({
          title: "Release Version",
          prompt: "Enter the release version (e.g. 1.2.3)",
          placeHolder: "1.2.3",
          ignoreFocusOut: true,
          validateInput: (value) => {
            if (!value.trim()) {
              return "Version is required.";
            }
            return null;
          },
        });

        if (!version) {
          vscode.window.showWarningMessage(
            "Release notes generation cancelled (no version provided)."
          );
          return;
        }

        // 2.2 Release type
        const releaseType = await vscode.window.showQuickPick(
          ["major", "minor", "patch", "hotfix", "other"],
          {
            placeHolder: "Select release type",
            ignoreFocusOut: true,
          }
        );

        // 2.3 Features (multi-line)
        const featuresRaw = await vscode.window.showInputBox({
          title: "Features",
          prompt:
            "List new features (one per line). Leave empty if there are no new features.",
          placeHolder: "Feature 1\nFeature 2\nFeature 3",
          ignoreFocusOut: true,
          value: "",
        });

        // 2.4 Bug fixes
        const fixesRaw = await vscode.window.showInputBox({
          title: "Bug Fixes",
          prompt:
            "List bug fixes (one per line). Leave empty if there are no fixes.",
          placeHolder: "Fix 1\nFix 2",
          ignoreFocusOut: true,
          value: "",
        });

        // 2.5 Breaking changes
        const breakingRaw = await vscode.window.showInputBox({
          title: "Breaking Changes",
          prompt:
            "List breaking changes (one per line). Leave empty if there are none.",
          placeHolder: "Breaking change 1",
          ignoreFocusOut: true,
          value: "",
        });

        // 3. Convert multi-line input to Markdown bullets
        const toBullets = (raw?: string) =>
          raw
            ?.split("\n")
            .map((line) => line.trim())
            .filter((line) => line.length > 0)
            .map((line) => `- ${line}`)
            .join("\n") || "";

        const features = toBullets(featuresRaw);
        const fixes = toBullets(fixesRaw);
        const breaking = toBullets(breakingRaw);

        // 4. Build Markdown block
        const now = new Date();
        const formattedDate = now.toISOString().slice(0, 10); // YYYY-MM-DD

        let block = `## v${version} - ${formattedDate}\n`;

        if (releaseType) {
          block += `**Type:** ${releaseType}\n\n`;
        } else {
          block += `\n`;
        }

        if (features) {
          block += `### ✨ Features\n${features}\n\n`;
        }

        if (fixes) {
          block += `### 🐛 Fixes\n${fixes}\n\n`;
        }

        if (breaking) {
          block += `### ⚠️ Breaking Changes\n${breaking}\n\n`;
        }

        if (!features && !fixes && !breaking) {
          block += `_No user-visible changes listed._\n\n`;
        }

        // 5. Prepare to write RELEASE_NOTES.md
        const config = vscode.workspace.getConfiguration("releaseNotesGenerator");
				const fileName = config.get<string>("fileName") || "RELEASE_NOTES.md";
        const filePath = path.join(rootPath, fileName);
        const fileUri = vscode.Uri.file(filePath);

        let existingContent = "";
        try {
          existingContent = await fs.readFile(filePath, "utf8");
        } catch (error: any) {
          // If file doesn't exist, fs.readFile will throw. We'll create it.
          existingContent = "";
        }

        // 6. Merge new release at the top
        let newContent: string;

        if (!existingContent) {
          // File didn't exist or was empty
          newContent = `# Release Notes\n\n${block}`;
        } else {
          // File exists, ensure it starts with "# Release Notes"
          if (/^#\s*Release Notes/i.test(existingContent)) {
            // Insert block after the title line
            const withoutTitle = existingContent.replace(
              /^#\s*Release Notes\s*/i,
              ""
            );
            newContent = `# Release Notes\n\n${block}${withoutTitle.trim() ? withoutTitle : ""}`;
          } else {
            // If file has some other content, just prepend
            newContent = `# Release Notes\n\n${block}${existingContent}`;
          }
        }

        // 7. Write to the file
        await fs.writeFile(filePath, newContent, "utf8");

        // 8. Open file in editor
        const doc = await vscode.workspace.openTextDocument(fileUri);
        await vscode.window.showTextDocument(doc);

        vscode.window.showInformationMessage(
          `Release notes generated for v${version} in ${fileName}`
        );
      } catch (error: any) {
        console.error(error);
        vscode.window.showErrorMessage(
          "Failed to generate release notes: " + (error?.message || error)
        );
      }
    }
  );

  context.subscriptions.push(disposable);
}

export function deactivate() {}
