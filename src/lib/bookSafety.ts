// What a book's page may do inside Noesis: show itself. Scripts are already off (epub.js puts each page in a frame
// that runs none); this also takes them out, along with anything that would call an outside server, which could tell
// that server when and where the book is being read.

const POLICY =
  "default-src 'none'; img-src blob: data:; media-src blob: data:; font-src blob: data:; style-src blob: data: 'unsafe-inline'; form-action 'none'"

const REMOVE = 'script,iframe,frame,object,embed,applet,portal,noscript,meta[http-equiv],form'
const LOADS = ['src', 'poster', 'data', 'background', 'srcset']
const XLINK = 'http://www.w3.org/1999/xlink'
/** An address with a scheme or a host of its own, other than the book's own unpacked files. */
const outside = (value: string) =>
  /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value) && !/^\s*(?:blob:|data:(?:image|font|audio|video)\/)/i.test(value)
const runs = (value: string) =>
  // eslint-disable-next-line no-control-regex
  /^(?:javascript|vbscript|data):/i.test(value.replace(/[\x00-\x20]+/g, ''))

export function makePageSafe(document: Document): void {
  const root = document.documentElement
  if (!root) return
  // By local name as well, since a book's XHTML can put these under any prefix.
  const banned = new Set([
    'script',
    'iframe',
    'frame',
    'object',
    'embed',
    'applet',
    'portal',
    'noscript',
    'form',
    'foreignobject',
  ])
  for (const element of [...root.querySelectorAll('*')]) {
    const name = element.localName.toLowerCase()
    // A form's words are part of the book; only the form itself goes.
    if (name === 'form' || name === 'noscript') element.replaceWith(...element.childNodes)
    // epub.js has already pointed the first at this page, for the book's own links; no other base counts.
    else if (name === 'base' && element !== root.querySelector('base')) element.remove()
    else if (banned.has(name) || element.matches(REMOVE)) element.remove()
    else if (name === 'link' && !/^(?:alternate\s+)?stylesheet$/i.test(element.getAttribute('rel') ?? ''))
      element.remove()
  }
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.localName.toLowerCase()
      const link = name === 'href' || attribute.namespaceURI === XLINK
      const picture = /^(image|use|feimage|link|animate|set)$/i.test(element.localName)
      if (
        name.startsWith('on') ||
        name === 'ping' ||
        name === 'srcdoc' ||
        (link && runs(attribute.value)) ||
        ((LOADS.includes(name) || (link && picture)) && attribute.value.split(/,\s+/).some(outside))
      )
        element.removeAttributeNode(attribute)
    }
  }
  const head = [...root.children].find((child) => child.localName === 'head')
  if (!head) return
  // The rule that holds whatever the above missed, stylesheets included.
  const meta = document.createElementNS(head.namespaceURI ?? 'http://www.w3.org/1999/xhtml', 'meta')
  meta.setAttribute('http-equiv', 'Content-Security-Policy')
  meta.setAttribute('content', POLICY)
  head.prepend(meta)
}
