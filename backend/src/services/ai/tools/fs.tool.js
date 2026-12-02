import { tool } from "@langchain/core/tools";
import axios from "axios";
import { directory, file, fileWithContent, writeBatch, deleteBatch, validateServerUrl } from "../../../validators/fs.validator.js";

// Supply the authorized project's mini-server URL from the backend.
export function createFsTools({ serverUrl, token }) {
  const endpoint = validateServerUrl(serverUrl);

  async function request(method, route, { path, data }, config) {
    const url = new URL(route, endpoint);
    if (path && path !== ".") url.searchParams.set("path", path);
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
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
        data,
      });
      if (response.status < 200 || response.status >= 300) {
        return JSON.stringify({ ok: false, status: response.status, path, error: response.data });
      }
      const body = response.data;
      const result = JSON.parse(body);
      return JSON.stringify({ ok: result.ok, path, data: result });
    } catch (error) {
      if (config?.signal?.aborted) throw error;
      return JSON.stringify({
        ok: false, path,
        error: "No valid mini-server response. Check project state before retrying a write.",
      });
    }
  }

  const listFiles = tool(
    (input, config) => request("GET", "/tree", input, config),
    {
      name: "list_files",
      description: "List files recursively. Omit path for the project root. Check truncated for incomplete results.",
      schema: directory,
    }
  );

  const readFile = tool(
    (input, config) => request("GET", "/files", input, config),
    { name: "read_file", description: "Read one text file.", schema: file }
  );

  const createFile = tool(
    (input, config) => request("PUT", "/files", { data: { files: [input] } }, config),
    {
      name: "create_file",
      description: "Write a new text file. The server overwrites an existing path.",
      schema: fileWithContent,
    }
  );

  const updateFile = tool(
    (input, config) => request("PUT", "/files", { data: { files: [input] } }, config),
    {
      name: "update_file",
      description: "Write the full contents of a text file. Missing files are created.",
      schema: fileWithContent,
    }
  );

  const deleteFile = tool(
    ({ path }, config) => request("DELETE", "/files", { data: { paths: [path] } }, config),
    { name: "delete_file", description: "Delete one file or directory. Directories are removed recursively.", schema: file }
  );

  const writeFiles = tool(
    (data, config) => request("PUT", "/files", { data }, config),
    { name: "write_files", description: "Create or replace multiple text files in one batch.", schema: writeBatch }
  );
  const deleteFiles = tool(
    (data, config) => request("DELETE", "/files", { data }, config),
    { name: "delete_files", description: "Delete multiple files or directories. Check deleted and notFound.", schema: deleteBatch }
  );
  return [listFiles, readFile, createFile, updateFile, deleteFile, writeFiles, deleteFiles];
}
