const DROP = "script,style,link,meta,iframe,frame,object,embed,form,input,button,textarea,select,base,svg,math";

/** Defense in depth for server-sanitized HTML: removes active content, event handlers and external styles. */
export function sanitizeArticleHtml(html: string): string {
  if (typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.body.querySelectorAll(DROP).forEach((el) => el.remove());
  doc.body.querySelectorAll<HTMLElement>("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith("on") || name === "style" || name === "srcdoc") el.removeAttribute(attr.name);
      else if ((name === "href" || name === "src" || name === "xlink:href") && /^(javascript|vbscript|data:text\/html)/.test(value)) el.removeAttribute(attr.name);
    }
    if (el.tagName === "IMG") el.setAttribute("loading", "lazy");
    if (el.tagName === "A") el.setAttribute("rel", "noopener noreferrer");
  });
  return doc.body.innerHTML;
}
