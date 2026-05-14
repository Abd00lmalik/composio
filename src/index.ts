import { Composio } from "@composio/core";
import { writeFile } from "fs/promises";

const apiKey = process.env.COMPOSIO_API_KEY;

if (!apiKey || apiKey.trim() === "") {
  console.error("Error: COMPOSIO_API_KEY is not set. Run scaffold.sh first to create your .env file.");
  process.exit(1);
}

const composio = new Composio({ apiKey });

// Fetch Google Super tools
const googleTools = await composio.tools.getRawComposioTools({
  toolkits: ["googlesuper"],
  limit: 1000,
});

await writeFile(
  "googlesuper_tools.json",
  JSON.stringify(googleTools, null, 2),
  "utf-8"
);
console.log(`Fetched ${googleTools.length} Google Super tools`);

// Fetch GitHub tools
const githubTools = await composio.tools.getRawComposioTools({
  toolkits: ["github"],
  limit: 1000,
});

await writeFile(
  "github_tools.json",
  JSON.stringify(githubTools, null, 2),
  "utf-8"
);
console.log(`Fetched ${githubTools.length} GitHub tools`);
