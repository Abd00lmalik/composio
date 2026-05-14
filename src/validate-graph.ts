import { readFile } from "fs/promises";
import { existsSync } from "fs";

async function main() {
  let totalPass = 0;
  let totalFail = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`✅ PASS: ${message}`);
      totalPass++;
    } else {
      console.error(`❌ FAIL: ${message}`);
      totalFail++;
    }
  }

  // 1. googlesuper_tools.json exists and is non-empty
  const gsExists = existsSync("googlesuper_tools.json");
  let gsEmpty = true;
  if (gsExists) {
    const d = JSON.parse(await readFile("googlesuper_tools.json", "utf-8"));
    if (d.length > 0) gsEmpty = false;
  }
  assert(gsExists && !gsEmpty, "googlesuper_tools.json exists and is non-empty");

  // 2. github_tools.json exists and is non-empty
  const ghExists = existsSync("github_tools.json");
  let ghEmpty = true;
  if (ghExists) {
    const d = JSON.parse(await readFile("github_tools.json", "utf-8"));
    if (d.length > 0) ghEmpty = false;
  }
  assert(ghExists && !ghEmpty, "github_tools.json exists and is non-empty");

  // 3. dependency_graph.json exists
  const graphExists = existsSync("dependency_graph.json");
  assert(graphExists, "dependency_graph.json exists");

  if (!graphExists) {
    console.log(`\nResults: ${totalPass} Passed, ${totalFail} Failed`);
    process.exit(1);
  }

  const graphStr = await readFile("dependency_graph.json", "utf-8");
  const graph = JSON.parse(graphStr);
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];

  // 4. Graph has at least one node with toolkit === "GOOGLESUPER"
  assert(nodes.some((n: any) => n.toolkit === "GOOGLESUPER"), "Graph has at least one node with toolkit === 'GOOGLESUPER'");

  // 5. Graph has at least one node with toolkit === "GITHUB"
  assert(nodes.some((n: any) => n.toolkit === "GITHUB"), "Graph has at least one node with toolkit === 'GITHUB'");

  // 6. Graph has at least one edge
  assert(edges.length > 0, "Graph has at least one edge");

  // 7. Every edge from references an existing node ID
  const nodeIds = new Set(nodes.map((n: any) => n.id));
  const invalidFrom = edges.filter((e: any) => !nodeIds.has(e.from));
  assert(edges.length > 0 && invalidFrom.length === 0, "Every edge from references an existing node ID");

  // 8. Every edge to references an existing node ID
  const invalidTo = edges.filter((e: any) => !nodeIds.has(e.to));
  assert(edges.length > 0 && invalidTo.length === 0, "Every edge to references an existing node ID");

  // 9. No duplicate edge IDs
  const edgeIds = edges.map((e: any) => e.id);
  const uniqueEdgeIds = new Set(edgeIds);
  assert(edgeIds.length === uniqueEdgeIds.size, "No duplicate edge IDs");

  // 10. No duplicate node IDs
  const uniqueNodeIds = new Set(nodes.map((n: any) => n.id));
  assert(nodes.length === uniqueNodeIds.size, "No duplicate node IDs");

  // 11. No edges where from === to
  const selfEdges = edges.filter((e: any) => e.from === e.to);
  assert(selfEdges.length === 0, "No edges where from === to");

  // 12. No nodes with empty id or empty label
  const invalidNodes = nodes.filter((n: any) => !n.id || !n.label);
  assert(invalidNodes.length === 0, "No nodes with empty id or empty label");

  // 13. README-confirmed edges exist (thread_id and email cases)
  const threadEdges = edges.filter((e: any) => e.parameterName.includes("thread") && nodes.find((n:any)=>n.id===e.from)?.subService === "Gmail");
  const emailEdges = edges.filter((e: any) => (e.parameterName.includes("email") || e.parameterName === "to" || e.parameterName === "recipient") && nodes.find((n:any)=>n.id===e.from)?.subService === "Contacts");
  
  assert(threadEdges.length > 0 && emailEdges.length > 0, "README-confirmed edges exist (thread_id and email)");

  console.log(`\nResults: ${totalPass} Passed, ${totalFail} Failed`);
}

main().catch(console.error);
