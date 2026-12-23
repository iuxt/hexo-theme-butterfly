/**
 * Stylus renderer
 */

'use strict'

hexo.extend.filter.register('stylus:renderer', style => {
  const { syntax_highlighter: syntaxHighlighter, highlight } = hexo.config
  const { enable, line_number: lineNumber } = highlight
  const highlightEnable = syntaxHighlighter ? syntaxHighlighter === 'highlight.js' : enable

  style.define('$highlight_enable', highlightEnable)
    .define('$highlight_line_number', lineNumber)
})
