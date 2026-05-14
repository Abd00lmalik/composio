import { readFile, writeFile } from "fs/promises";
import { existsSync } from "fs";

type OperationType = "LIST" | "SEARCH" | "FIND" | "GET" | "CREATE" | "UPDATE" | "DELETE" | "BATCH" | "WATCH" | "OTHER";

interface Node {
  id: string;
  label: string;
  toolkit: "GOOGLESUPER" | "GITHUB";
  subService: string;
  description: string;
  requiredParams: string[];
  optionalParams: string[];
  operationType: OperationType;
  category: "read" | "write" | "destructive" | "mixed";
}

interface Edge {
  id: string;
  from: string;
  to: string;
  label: string;
  parameterName: string;
  confidence: "high" | "medium" | "low";
  reason: string;
}

interface GraphData {
  metadata: {
    generatedAt: string;
    toolkits: string[];
    nodeCount: number;
    edgeCount: number;
  };
  nodes: Node[];
  edges: Edge[];
}

function getGoogleSuperSubService(slug: string, description: string): string {
  const t = slug.toUpperCase();
  if (t.includes("GMAIL") || t.includes("MAIL") || t.includes("MESSAGE") || t.includes("THREAD") || t.includes("LABEL") || t.includes("DRAFT")) return "Gmail";
  if (t.includes("CALENDAR") || t.includes("EVENT") || t.includes("ACL")) return "Calendar";
  if (t.includes("DRIVE") || t.includes("FILE") || t.includes("FOLDER") || t.includes("PERMISSION") || t.includes("PARENT")) return "Drive";
  if (t.includes("SHEET") || t.includes("SPREADSHEET") || t.includes("RANGE") || t.includes("PIVOT")) return "Sheets";
  if (t.includes("CONTACT") || t.includes("PEOPLE")) return "Contacts";
  if (t.includes("PHOTO") || t.includes("ALBUM") || t.includes("MEDIA")) return "Photos";
  if (t.includes("ANALYTICS") || t.includes("REPORT") || t.includes("DIMENSION") || t.includes("METRIC") || t.includes("PROPERTY")) return "Analytics";
  if (t.includes("TASKLIST") || t.includes("TASK")) return "Tasks";
  if (t.includes("MAP") || t.includes("GEOCODE") || t.includes("PLACE") || t.includes("GEO")) return "Maps";
  if (t.includes("AD") || t.includes("CAMPAIGN") || t.includes("CUSTOMER_LIST")) return "Ads";
  return "Other";
}

function getGitHubSubService(slug: string, description: string): string {
  const t = slug.toUpperCase();
  if (t.includes("ISSUE") || t.includes("ASSIGNEE") || t.includes("SUB_ISSUE")) return "Issues";
  if (t.includes("PULL") || t.includes("PR") || t.includes("REVIEW") || t.includes("MERGE")) return "Pull Requests";
  if (t.includes("WORKFLOW") || t.includes("RUN") || t.includes("JOB") || t.includes("ARTIFACT")) return "Actions";
  if (t.includes("NOTIFICATION") || t.includes("THREAD")) return "Notifications";
  if (t.includes("RELEASE") || t.includes("TAG") || t.includes("ASSET")) return "Releases";
  if (t.includes("BRANCH") || t.includes("PROTECTION") || t.includes("STATUS_CHECK")) return "Branches";
  if (t.includes("ORGANIZATION") || t.includes("ORG") || t.includes("TEAM") || t.includes("ROLE")) return "Organizations";
  if (t.includes("PROJECT")) return "Projects";
  if (t.includes("USER") || t.includes("FOLLOWER") || t.includes("SOCIAL") || t.includes("EMAIL")) return "Users";
  if (t.includes("REPOSITORY") || t.includes("REPO") || t.includes("COLLABORATOR") || t.includes("FORK")) return "Repositories";
  if (t.includes("GIST")) return "Gists";
  if (t.includes("CODESPACE")) return "Codespaces";
  return "Other";
}

function getOperationType(slug: string): OperationType {
  const t = slug.toUpperCase();
  if (t.includes("_LIST")) return "LIST";
  if (t.includes("_SEARCH")) return "SEARCH";
  if (t.includes("_FIND")) return "FIND";
  if (t.includes("_GET")) return "GET";
  if (t.includes("_CREATE") || t.includes("_INSERT") || t.includes("_ADD")) return "CREATE";
  if (t.includes("_UPDATE") || t.includes("_PATCH")) return "UPDATE";
  if (t.includes("_DELETE") || t.includes("_REMOVE")) return "DELETE";
  if (t.includes("_BATCH")) return "BATCH";
  if (t.includes("_WATCH")) return "WATCH";
  return "OTHER";
}

function getCategory(opType: OperationType): "read" | "write" | "destructive" | "mixed" {
  if (["LIST", "SEARCH", "FIND", "GET"].includes(opType)) return "read";
  if (["CREATE", "UPDATE"].includes(opType)) return "write";
  if (["DELETE"].includes(opType)) return "destructive";
  return "mixed";
}

function isProvider(tool: Node, matchCriteria: (t: Node) => boolean): boolean {
  return matchCriteria(tool);
}

function addEdge(edges: Edge[], from: Node, to: Node, paramName: string, confidence: "high" | "medium" | "low", reason: string) {
  if (from.id === to.id) return;
  const id = `edge-${from.id}-${to.id}-${paramName}`;
  if (!edges.some(e => e.id === id)) {
    edges.push({ id, from: from.id, to: to.id, label: `provides ${paramName}`, parameterName: paramName, confidence, reason });
  }
}

async function main() {
  const nodes: Node[] = [];
  
  async function loadTools(filename: string, toolkit: "GOOGLESUPER" | "GITHUB") {
    if (!existsSync(filename)) return;
    const content = await readFile(filename, "utf-8");
    const rawTools = JSON.parse(content);
    for (const raw of rawTools) {
      const id = raw.slug || raw.name || "";
      const label = raw.name || raw.displayName || id;
      const description = raw.description || "";
      const subService = toolkit === "GOOGLESUPER" ? getGoogleSuperSubService(id, description) : getGitHubSubService(id, description);
      const opType = getOperationType(id);
      const category = getCategory(opType);
      
      let requiredParams: string[] = [];
      let optionalParams: string[] = [];
      const params = raw.inputParameters || raw.parameters;
      if (params && params.properties) {
        const props = params.properties;
        const required = params.required || [];
        for (const p of Object.keys(props)) {
          if (required.includes(p)) requiredParams.push(p);
          else optionalParams.push(p);
        }
      }
      
      nodes.push({ id, label, toolkit, subService, description, requiredParams, optionalParams, operationType: opType, category });
    }
  }

  await loadTools("googlesuper_tools.json", "GOOGLESUPER");
  await loadTools("github_tools.json", "GITHUB");

  const edges: Edge[] = [];

  for (const consumer of nodes) {
    const allParams = [...consumer.requiredParams, ...consumer.optionalParams];

    for (const param of allParams) {
      const t = param;
      
      // GOOGLE SUPER
      if (consumer.toolkit === "GOOGLESUPER") {
        const ss = consumer.subService;

        // Gmail
        if (["thread_id", "threadId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Gmail" && ["LIST", "SEARCH", "FIND", "GET"].includes(p.operationType) && p.id.includes("THREAD"))
               .forEach(p => addEdge(edges, p, consumer, t, consumer.description.toLowerCase().includes("thread") ? "high" : "medium", "Provides Gmail thread ID"));
        }
        if (["message_id", "messageId", "messageIds"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Gmail" && ["LIST", "SEARCH", "FIND", "GET"].includes(p.operationType) && (p.id.includes("MESSAGE") || p.id.includes("EMAIL")))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Gmail message ID"));
        }
        if (["label_id", "label_ids", "addLabelIds", "removeLabelIds"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Gmail" && (p.id.includes("LIST_LABELS") || p.id.includes("LABELS")))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Gmail label ID"));
        }
        if (["email_address", "emailAddress", "to", "recipient", "recipient_email"].includes(t) && ss === "Gmail" && (consumer.id.includes("SEND") || consumer.id.includes("SHARE") || consumer.id.includes("REPLY"))) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Contacts" && ["LIST", "SEARCH", "FIND", "GET"].includes(p.operationType))
               .forEach(p => addEdge(edges, p, consumer, t, "medium", "Contacts search provides email for sending"));
        }

        // Calendar
        if (["calendar_id", "calendarId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Calendar" && (p.id.includes("CALENDAR_LIST") || p.id.includes("LIST_CALENDARS")))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Calendar ID"));
        }
        if (["event_id", "eventId"].includes(t) && ss === "Calendar") {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Calendar" && ["LIST", "SEARCH"].includes(p.operationType) && p.id.includes("EVENT"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Calendar Event ID"));
        }
        if (["rule_id", "ruleId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Calendar" && p.id.includes("ACL_LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "ACL list provides rule ID"));
        }

        // Drive
        if (["file_id", "fileId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Drive" && (p.id.includes("LIST_FILES") || p.id.includes("FIND_FILE") || p.id.includes("SEARCH_FILES")))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Drive File ID"));
        }
        if (["folder_id", "folderId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Drive" && (p.id.includes("LIST_FOLDERS") || p.id.includes("GET_FOLDER") || p.id.includes("FOLDER")))
               .forEach(p => addEdge(edges, p, consumer, t, "medium", "Provides Drive Folder ID"));
        }

        // Sheets
        if (["spreadsheet_id", "spreadsheetId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Sheets" && ["LIST", "SEARCH"].includes(p.operationType))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Spreadsheet ID"));
        }
        if (t === "sheet_id") {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Sheets" && p.operationType === "GET")
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Sheet ID"));
        }
        if (t === "sheet_name") {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Sheets" && ["GET", "LIST"].includes(p.operationType))
               .forEach(p => addEdge(edges, p, consumer, t, "medium", "Provides Sheet Name"));
        }

        // Photos
        if (t === "albumId") {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Photos" && p.id.includes("LIST_ALBUMS"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Photos Album ID"));
        }
        if (["mediaItemIds", "mediaItemId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Photos" && p.id.includes("LIST_MEDIA_ITEMS"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Media Item ID"));
        }

        // Analytics
        if (t === "property" && consumer.description.includes("properties/{id}")) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Analytics" && ["LIST", "SEARCH"].includes(p.operationType) && p.id.includes("PROPERT"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Analytics Property ID"));
        }

        // Tasks
        if (["tasklist_id", "tasklistId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Tasks" && p.id.includes("LIST_TASKLISTS"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Tasklist ID"));
        }
        if (["task_id", "taskId"].includes(t)) {
          nodes.filter(p => p.toolkit === "GOOGLESUPER" && p.subService === "Tasks" && p.id.includes("LIST_TASKS"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Task ID"));
        }
      }

      // GITHUB
      if (consumer.toolkit === "GITHUB") {
        const ss = consumer.subService;

        // Repositories
        if (consumer.requiredParams.includes("repo") && consumer.requiredParams.includes("owner") && ["write", "destructive"].includes(consumer.category) && ss === "Repositories") {
          // This creates a dependency for repo operations
          if (t === "repo") {
            nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Repositories" && ["LIST", "SEARCH"].includes(p.operationType))
                 .forEach(p => addEdge(edges, p, consumer, `repo+owner`, "medium", "Provides GitHub Owner/Repo pair"));
          }
        }

        // Issues
        if (t === "issue_number") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Issues" && (p.id.includes("LIST_ISSUES") || p.id.includes("SEARCH_ISSUES")))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Issue Number"));
        }

        // Pull Requests
        if (t === "pull_number") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Pull Requests" && ["LIST", "SEARCH"].includes(p.operationType))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides PR Number"));
        }

        // Actions
        if (t === "run_id") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Actions" && p.id.includes("LIST") && p.id.includes("RUN"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Workflow Run ID"));
        }
        if (t === "job_id") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Actions" && p.id.includes("LIST") && p.id.includes("JOB"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Workflow Job ID"));
        }
        if (t === "runner_id") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Actions" && p.id.includes("LIST") && p.id.includes("RUNNER"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Runner ID"));
        }

        // Notifications
        if (t === "thread_id" && ss === "Notifications") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Notifications" && p.id.includes("LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides GitHub Thread ID"));
        }

        // Organizations
        if (t === "role_id") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Organizations" && p.id.includes("LIST") && p.id.includes("ROLE"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Role ID"));
        }
        if (t === "team_slug") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Organizations" && p.id.includes("LIST") && p.id.includes("TEAM"))
               .forEach(p => addEdge(edges, p, consumer, t, "medium", "Provides Team Slug"));
        }

        // Projects
        if (t === "project_id" || t === "project_number") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Projects" && p.id.includes("LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Project ID/Number"));
        }

        // Releases
        if (t === "release_id") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Releases" && p.id.includes("LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Release ID"));
        }

        // Users
        if (["username", "login"].includes(t) && ss !== "Users" && (consumer.description.includes("user") || consumer.description.includes("lookup"))) {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Users" && ["SEARCH", "GET"].includes(p.operationType))
               .forEach(p => addEdge(edges, p, consumer, t, "low", "Provides GitHub Username"));
        }

        // Pages
        if (t === "pages_deployment_id") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.id.includes("PAGES") && p.id.includes("LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Pages Deployment ID"));
        }

        // Branches
        if (t === "branch" && ss === "Branches" && (consumer.id.includes("PROTECTION") || consumer.id.includes("RESTRICTION"))) {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Branches" && p.id.includes("LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "medium", "Provides Branch Name"));
        }

        // Codespaces
        if (t === "codespace_name") {
          nodes.filter(p => p.toolkit === "GITHUB" && p.subService === "Codespaces" && p.id.includes("LIST"))
               .forEach(p => addEdge(edges, p, consumer, t, "high", "Provides Codespace Name"));
        }
      }
    }
  }

  const graphData: GraphData = {
    metadata: {
      generatedAt: new Date().toISOString(),
      toolkits: ["GOOGLESUPER", "GITHUB"],
      nodeCount: nodes.length,
      edgeCount: edges.length
    },
    nodes,
    edges
  };

  await writeFile("dependency_graph.json", JSON.stringify(graphData, null, 2), "utf-8");
  console.log(`Wrote dependency_graph.json with ${nodes.length} nodes and ${edges.length} edges`);
}

main().catch(console.error);
