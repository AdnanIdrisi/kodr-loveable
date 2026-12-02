import { tool } from "@langchain/core/tools";
import axios from "axios";
import { directory, file, fileWithContent, validateServerUrl } from "../../../validators/fs.validator.js";

// Supply the authorized project's mini-server URL from the backend.
export function createFsTools({ serverUrl, token }) {
  const endpoint = validateServerUrl(serverUrl);

  async function request(method, route, { path, content }, config) {
    const url = new URL(route, endpoint);
    url.searchParams.set("path", path);
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (content !== undefined) headers["Content-Type"] = "application/json";
    const timeout = AbortSignal.timeout(10000);
    const signal = config?.signal
      ? AbortSignal.any([timeout, config.signal])
      : timeout;

    try {
      const response = await axios.request({
        url: url.href,
        method,
        headers,
        signal,
        maxRedirects: 0,
        responseType: "text",
        validateStatus: () => true,
        data: content === undefined ? undefined : { content },
      });
      if (response.status < 200 || response.status >= 300) {
        return JSON.stringify({ ok: false, status: response.status, path });
      }
      const body = response.data;
      return JSON.stringify({ ok: true, path, data: body ? JSON.parse(body) : null });
    } catch (error) {
      if (config?.signal?.aborted) throw error;
      return JSON.stringify({
        ok: false, path,
        error: "No valid mini-server response. Check project state before retrying a write.",
      });
    }
  }

  const listFiles = tool(
    (input, config) => request("GET", "/fs/entries", input, config),
    {
      name: "list_files",
      description: "List directory entries. Use . for the project root.",
      schema: directory,
    }
  );

  const readFile = tool(
    (input, config) => request("GET", "/fs/file", input, config),
    { name: "read_file", description: "Read one text file.", schema: file }
  );

  const createFile = tool(
    (input, config) => request("POST", "/fs/file", input, config),
    {
      name: "create_file",
      description: "Create a new text file. Fails if it already exists.",
      schema: fileWithContent,
    }
  );

  const updateFile = tool(
    (input, config) => request("PUT", "/fs/file", input, config),
    {
      name: "update_file",
      description: "Replace the full contents of an existing text file.",
      schema: fileWithContent,
    }
  );

  const deleteFile = tool(
    (input, config) => request("DELETE", "/fs/file", input, config),
    { name: "delete_file", description: "Delete one existing file.", schema: file }
  );

  return [listFiles, readFile, createFile, updateFile, deleteFile];
}
