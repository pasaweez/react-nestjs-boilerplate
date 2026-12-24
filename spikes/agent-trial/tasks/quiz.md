Answer these questions about the repo. Change no file and run nothing: read only. For each answer give the exact file paths.

1. Which process sends the HTTP request of a webhook to the customer, and which file starts that process?
2. A new core feature `teams` needs its own REST routes in api. In which existing file do you register its controller and providers?
3. A new MCP tool should delete a task. The tool needs a route in api that does not exist yet. Which existing files do you change?
4. Can `apps/mcp` read the SQLite file directly to save a call? Which rule decides this?
5. You add a field to a response schema of a public route. Which command do you run, which file must be in the commit, and which generated code must not be?
6. You add a model to api and a model to events. How does each database get the new table or collection?
7. Where do you declare a new Socket.IO event for the tasks example, and which class sends it?
8. Core code in `apps/api/src/auth/` wants to call `TasksService`. Is that allowed, and what checks it?
