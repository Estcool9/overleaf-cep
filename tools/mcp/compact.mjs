// Shorter descriptions for the longest tools of overleaf-web-mcp 2.0.0. They keep what a
// model needs before the call; the server's error messages explain the rest.
const DISK =
  "Paths are on the MCP server's own disk, in a private folder removed at the end of the session, which a remote assistant cannot open."

export const DESCRIPTIONS = {
  import_project_zip: `Creates a project from a .zip of LaTeX sources. ${DISK} The returned name can differ from the one asked for. If an error carries a projectId, the project exists: do not import again. Set the root document afterwards if needed.`,
  manage_tags:
    'Creates, edits or deletes the tags of the dashboard, or adds projects to a tag or removes them. Ids come from list_projects with includeTags. create: name, optional color. edit: tagId and name or color. delete: tagId and confirmName equal to the tag name; projects are kept. add_projects, remove_projects: tagId and projectIds (1 to 100). On OUTCOME_UNKNOWN, read the tags before acting. Confirm deletes with the user first.',
  search_project:
    'Finds a literal string (not a regular expression) in the text documents of a project. Returns filePath, line, column and a preview for each match. path narrows the search to a document or folder. At most 300 documents per call; truncated says when something was left out.',
  write_file:
    'Replaces a text document, changing only the words that differ. Needs the revision from read_file. Give exactly one of content (whole text), edits (1 to 100 { oldText, newText }, in order, each oldText matching exactly once, spaces and line ends included) or localPath. writeMode tracked records tracked changes. On REVISION_CONFLICT or details.kind applied_untracked, read the file again before writing. A timed-out write is checked, never resent. Emoji are refused on legacy documents.',
  create_file:
    'Creates a text document, with optional content (writeMode tracked records it as tracked changes). If an error has details.created true, the document exists: use read_file then write_file, do not create it again.',
  upload_file: `Uploads a file into a project folder. ${DISK} To send content from the call, use upload_content. Replacing a binary file needs overwrite true or expectedHash from get_project_tree. Replacing a text document has no revision check and needs uncheckedDocumentReplace true: prefer write_file.`,
  batch_upload: `Uploads several files to explicit project paths. ${DISK} onConflict: fail (default, nothing is uploaded), skip or overwrite; a text document also needs uncheckedDocumentReplace true. Failures are per file and never retried: read completed, failed and remaining. Confirm overwrites with the user first.`,
  download_file: `Downloads a document or file of the project to a path. ${DISK} To read text, use read_file. An existing file is replaced only with overwrite true.`,
  download_project_zip: `Downloads the whole project as a zip. ${DISK} An existing file is replaced only with overwrite true. About 10 downloads a minute per project.`,
  plan_sync: `Compares a folder with a project folder and changes nothing. ${DISK} Returns toUpload, identical, remoteOnly (what mirror mode would delete), conflicts, ignored and planToken. Show the plan to the user before sync_directory.`,
  sync_directory: `Makes a project folder match a folder. ${DISK} Call plan_sync first, confirm the plan with the user and pass its planToken; REMOTE_DRIFT means plan again. Only mirror mode deletes, and it needs confirmDeleteCount equal to the number of remoteOnly entries. An additive sync without a plan needs unplanned true. Failures are per file and never retried: read completed, failed and remaining.`,
  get_full_document:
    'Returns a LaTeX document with every \\input, \\include, \\subfile and \\import replaced by the file it names, from rootFilePath or the root document. unresolved lists the directives that could not be followed. sourceMap links each part of the text to its file and revision: edit that file with write_file or write_section, never write the flattened text. Long: prefer get_sections or read_file when one part is enough.',
  get_sections:
    'Lists the section headings of one file, with ids and offsets for get_section_content and write_section. followIncludes true also follows \\input and \\include from filePath; then pass followIncludes true to the two other tools as well, and use the revision given with each section. A section with spansFiles true cannot be written with write_section.',
  get_section_content:
    'Reads the body of one section, nested subsections included; the last section includes \\end{document} when the file holds it. Use the same filePath and followIncludes as in get_sections.',
  write_section:
    'Replaces the whole body of one section: read it first with get_section_content and keep what must survive, nested subsections and \\end{document} included. Needs the sectionId and the revision from get_sections, and the same followIncludes. Refuses a section with spansFiles true: use write_file. writeMode tracked records tracked changes. On REVISION_CONFLICT, read again.',
  check_references:
    'Finds broken references and citations without compiling: undefinedReferences, undefinedCitations, unusedLabels, unusedBibEntries, duplicateLabels, each with key, filePath and line. It reads the source, not TeX: keys built by macros are not understood, so check a result before acting on it.',
  compile_project:
    'Compiles the project and summarises its log. Without rootFilePath it builds the configured root document. Read summary.builtCleanly, not status: success only means that a PDF came out. summary has the first 20 errors and warnings, undefined references and citations, missing files and pageCount. draft skips images; stopOnFirstError keeps one error. On COMPILE_RATE_LIMITED, wait details.retryAfterMs. Do not compile in a loop.',
  get_compile_log:
    'Reads the LaTeX log of a build, or the BibTeX log with kind bibtex, without compiling. Uses the latest build of this session unless buildRef is given. Returns the last tail lines (default 200); format errors-only returns only the error lines. The summary of compile_project is often enough.',
  download_compile_output: `Saves the PDF or another output file of a build. ${DISK} To see the pages, use view_pdf. Uses the latest build of this session unless buildRef is given. An existing file is replaced only with overwrite true.`,
  inspect_build:
    'Maps between PDF and source with SyncTeX, or counts words. source_to_pdf: filePath, line, optional column; returns page, h, v, width, height in points from the top left. pdf_to_source: page, h, v; returns filePath and line. word_count: needs no build; counts from filePath or the root document through its includes. Uses the latest build of this session unless buildRef is given.',
  list_tracked_changes:
    'Lists tracked changes with their position, to accept or reject them with manage_tracked_changes. Give filePath for an exact list; without it, a document can be missing. Returns for each document its revision and its changes: changeId, type (insert or delete), start, end, excerpt, authorId, and pairedChangeId for the two halves of a replacement. Ids change as the document is edited: list again before deciding.',
  manage_tracked_changes:
    'Accepts or rejects tracked changes of one document. First call list_tracked_changes and confirm the changes with the user, then pass its filePath and revision, the changeIds (both halves of a replacement) and confirmCount equal to their number. Accepting a delete removes the text; rejecting an insert removes it too. List again after each decision, REVISION_CONFLICT or NOT_FOUND. On OUTCOME_UNKNOWN, read the document before acting.',
  manage_history:
    'create_label names the current version (comment): do it before a large edit. restore_file brings one document back to version or labelId and needs confirmPath equal to filePath. Restoring deletes the live document: changes and comments made since are lost, and it gets a new docId and revision. Confirm it with the user first. On OUTCOME_UNKNOWN, read the history before acting.',
}

/** One entry of tools/list. The answers still follow the output schema, which no model needs. */
export function compactTool({ outputSchema, ...tool }) {
  const { $schema, ...inputSchema } = tool.inputSchema
  return {
    ...tool,
    description: DESCRIPTIONS[tool.name] ?? tool.description,
    inputSchema,
  }
}

/** The same JSON without its indentation. Text that is not JSON is left alone. */
export function compactResult(message) {
  for (const part of message.result.content) {
    if (part.type !== 'text' || !/^[[{]\n/.test(part.text)) continue
    try {
      part.text = JSON.stringify(JSON.parse(part.text))
    } catch {}
  }
  return message
}
