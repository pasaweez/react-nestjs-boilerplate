// Minimal React SPA: Better Auth React client + plugin clients, exposed on window for the Playwright drivers.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { createAuthClient } from "better-auth/react";
import { twoFactorClient, jwtClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";

const api = new URLSearchParams(location.search).get("api") ?? "http://localhost:57002";
const client = createAuthClient({ baseURL: api, fetchOptions: { credentials: "include" }, plugins: [twoFactorClient(), passkeyClient(), jwtClient()] });
window.ba = client; window.api = api;
window.apiFetch = async (path, init = {}) => { const r = await fetch(api + path, { credentials: "include", ...init }); return { status: r.status, text: await r.text() }; };
function App() { const { data: session } = client.useSession(); const [n] = useState(0); return <pre id="out">{session ? `signed in as ${session.user.email}` : "signed out"}{n}</pre>; }
createRoot(document.getElementById("root")).render(<App />);
