function showCopyNotice (ele, text) {
  const newEle = document.createElement('div')
  newEle.className = 'copy-notice'
  newEle.textContent = text
  document.body.appendChild(newEle)

  const buttonRect = ele.getBoundingClientRect()
  const scrollTop = window.pageYOffset || document.documentElement.scrollTop
  const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft

  // X-axis boundary check
  const halfWidth = newEle.offsetWidth / 2
  const centerLeft = buttonRect.left + scrollLeft + buttonRect.width / 2
  const finalLeft = Math.max(halfWidth + 10, Math.min(window.innerWidth - halfWidth - 10, centerLeft))

  // Show tooltip below button if too close to top
  const normalTop = buttonRect.top + scrollTop - 40
  const shouldShowBelow = buttonRect.top < 60 || normalTop < 10

  const topValue = shouldShowBelow ? buttonRect.top + scrollTop + buttonRect.height + 10 : normalTop

  newEle.style.cssText = `
    top: ${topValue + 10}px;
    left: ${finalLeft}px;
    transform: translateX(-50%);
    opacity: 0;
    transition: opacity 0.3s ease, top 0.3s ease;
  `

  requestAnimationFrame(() => {
    newEle.style.opacity = '1'
    newEle.style.top = `${topValue}px`
  })

  setTimeout(() => {
    newEle.style.opacity = '0'
    newEle.style.top = `${topValue + 10}px`
    setTimeout(() => newEle.remove(), 300)
  }, 800)
}

function findTallBlocks (blocks, limit) {
  const tall = new Set()
  const hidden = []
  for (const block of blocks) {
    const height = block.offsetHeight
    if (height > limit) tall.add(block)
    else if (!height) hidden.push(block)
  }
  if (!hidden.length) return tall

  // Reveal each hidden tab only once, even if it contains multiple code blocks.
  const styles = new Map()
  for (const block of hidden) {
    for (let el = block; el && el !== document.body; el = el.parentElement) {
      if (styles.has(el)) break
      if (window.getComputedStyle(el).display === 'none') styles.set(el, el.getAttribute('style'))
    }
  }

  try {
    for (const el of styles.keys()) {
      el.style.setProperty('visibility', 'hidden', 'important')
      el.style.setProperty('display', 'block', 'important')
    }
    for (const block of hidden) {
      if (block.offsetHeight > limit) tall.add(block)
    }
  } finally {
    for (const [el, style] of styles) {
      if (style === null) el.removeAttribute('style')
      else el.setAttribute('style', style)
    }
  }
  return tall
}

async function copyCode (button, selector, messages) {
  const figure = button.closest('figure.highlight')
  const code = figure.querySelector(selector)
  if (!code) return
  figure.classList.add('copy-true')
  const text = code.innerText
  figure.classList.remove('copy-true')
  try {
    await navigator.clipboard.writeText(text)
    showCopyNotice(button, messages.success)
  } catch (err) {
    console.error('Failed to copy: ', err)
    showCopyNotice(button, messages.noSupport)
  }
}

function toggleFullpage (button) {
  const figure = button.closest('figure.highlight')
  const fullpage = figure.classList.toggle('code-fullpage')
  document.body.style.overflow = fullpage ? 'hidden' : ''
  button.classList.toggle('fa-down-left-and-up-right-to-center', fullpage)
  button.classList.toggle('fa-up-right-and-down-left-from-center', !fullpage)
}

function createToolbar (options, shrink, messages, language) {
  const toolbar = document.createElement('div')
  toolbar.className = 'highlight-tools'
  toolbar.classList.toggle('closed', shrink === true)
  toolbar.innerHTML = '<div class="macStyle"><div class="mac-close"></div><div class="mac-minimize"></div><div class="mac-maximize"></div></div>'

  function addIcon (className, onClick) {
    const icon = document.createElement('i')
    icon.className = className
    icon.addEventListener('click', () => onClick(icon))
    toolbar.appendChild(icon)
  }

  if (shrink !== undefined) addIcon('fas fa-angle-down expand', () => toolbar.classList.toggle('closed'))
  if (options.highlightLang) {
    const label = document.createElement('div')
    label.className = 'code-lang'
    label.textContent = language
    toolbar.appendChild(label)
  }
  if (options.highlightCopy) {
    const selector = options.plugin === 'highlight.js' ? 'table .code pre' : 'pre code'
    addIcon('fas fa-paste copy-button', button => copyCode(button, selector, messages))
  }
  if (options.highlightFullpage) addIcon('fa-solid fa-up-right-and-down-left-from-center fullpage-button', toggleFullpage)
  return toolbar
}

const processedBlocks = new WeakSet()

export function initCodeBlocks (options, shrink, messages) {
  if (!options) return
  const { highlightCopy, highlightLang, highlightHeightLimit, highlightFullpage, highlightMacStyle, plugin } = options
  const showTools = highlightCopy || highlightLang || shrink !== undefined || highlightFullpage || highlightMacStyle
  if (!showTools && !highlightHeightLimit) return

  const isHighlightJs = plugin === 'highlight.js'
  const blocks = isHighlightJs
    ? document.querySelectorAll('figure.highlight')
    : Array.from(document.querySelectorAll('code[class*="language-"]'), code => code.parentElement)

  const pending = []
  for (const block of blocks) {
    if (processedBlocks.has(block)) continue
    processedBlocks.add(block)
    if (!isHighlightJs) btf.wrap(block, 'figure', { class: 'highlight default' })
    pending.push(block)
  }

  // Inserting each toolbar invalidates layout. Finish measuring all blocks first.
  const tall = highlightHeightLimit ? findTallBlocks(pending, highlightHeightLimit + 30) : null
  for (const block of pending) {
    const fragment = document.createDocumentFragment()
    if (showTools) {
      const language = isHighlightJs
        ? block.classList[1] === 'plain' ? 'Code' : block.classList[1] || 'Code'
        : block.querySelector('code').className.replace('language-', '')
      fragment.appendChild(createToolbar(options, shrink, messages, language))
    }

    if (tall?.has(block)) {
      const expand = document.createElement('div')
      expand.className = 'code-expand-btn'
      expand.innerHTML = '<i class="fas fa-angle-double-down"></i>'
      expand.addEventListener('click', () => expand.classList.toggle('expand-done'))
      fragment.appendChild(expand)
    }

    if (isHighlightJs) block.prepend(fragment)
    else block.before(fragment)
  }
}
