import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
});

let renderId = 0;

/**
 * Render Mermaid Sankey source to an SVG string in a browser.
 * @param {string} source
 * @returns {Promise<string>}
 */
export async function renderSankey(source) {
  const definition = source.trim();
  if (!definition) {
    throw new Error('Enter a Mermaid Sankey diagram.');
  }
  if (!/^sankey(?:-beta)?[ \t]*\r?\n/.test(definition)) {
    throw new Error('Start the diagram with sankey-beta or sankey on its own line.');
  }

  const { svg } = await mermaid.render(`sankey-plus-${++renderId}`, definition);
  return svg;
}
