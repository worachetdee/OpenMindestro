// Each directory and file shares one case-insensitive namespace. Keep names
// visible to folder pickers and reserve space for extensions and copy numbers.
const encoder = new TextEncoder();
const bytes = (value: string) => encoder.encode(value).length;
const identity = (name: string) => name.toLowerCase().normalize("NFC");
function filename(input: string) {
  const clean = input.trim().replace(/[\/\\:*?"<>|\u0000-\u001f]/g, "-");
  let stem = "";
  for (const point of clean) {
    if (bytes(stem + point) > 200) break;
    stem += point;
  }
  stem = stem.replace(/[. ]+$/, "") || "untitled";
  return /^\.|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\.|$)/i.test(stem) ? "_" + stem : stem;
}
function quoted(value: string) {
  return JSON.stringify(value)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function exportPaths() {
  const paths = new Set<string>();
  const projects = new Map<string, string>();
  const counters = new Map<string, number>();
  function allocate(dir: string, label: string, extension = "") {
    const stem = dir + filename(label);
    const key = identity(stem + extension);
    let number = counters.get(key) ?? 1;
    let name = stem + extension;
    while (paths.has(identity(name))) name = stem + " (" + ++number + ")" + extension;
    counters.set(key, number);
    paths.add(identity(name));
    return name;
  }
  function note(title: string, project: string | null) {
    let dir = "",
      original = "";
    for (const part of project?.split("/") ?? []) {
      // Deep trees can also exceed the length limit for the entire path.
      // Keep the original project in front matter when a path is shortened.
      if (bytes(dir) > 400) break;
      original += part + "/";
      if (!projects.has(original)) projects.set(original, allocate(dir, part) + "/");
      dir = projects.get(original)!;
    }
    const name = allocate(dir, title, ".md");
    const fields: string[] = [];
    if (name !== dir + title + ".md") fields.push("openmindestro-title: " + quoted(title));
    if (project && dir !== project + "/") fields.push("openmindestro-project: " + quoted(project));
    return { name, fields };
  }
  function asset(id: string, extension: string) {
    paths.add("assets");
    return allocate("assets/", id, "." + extension);
  }
  return { note, asset };
}
