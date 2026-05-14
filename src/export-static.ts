import { mkdir, copyFile, rm } from "fs/promises";
import { existsSync } from "fs";
import { join } from "path";

async function main() {
  const distDir = "dist";
  
  // Clean old dist if exists
  if (existsSync(distDir)) {
    await rm(distDir, { recursive: true, force: true });
    console.log(`Removed old ${distDir}/ directory`);
  }
  
  // Create new dist
  await mkdir(distDir, { recursive: true });
  console.log(`Created ${distDir}/ directory`);
  
  const filesToCopy = [
    "index.html",
    "dependency_graph.json"
  ];
  
  for (const file of filesToCopy) {
    if (!existsSync(file)) {
      console.error(`❌ Error: Required file missing - ${file}`);
      process.exit(1);
    }
    
    await copyFile(file, join(distDir, file));
    console.log(`Copied ${file} -> ${distDir}/${file}`);
  }
  
  console.log("✅ Static export complete.");
}

main().catch(err => {
  console.error("❌ Export failed:", err);
  process.exit(1);
});
