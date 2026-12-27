const contentWidth = element => Array.from(element.children).reduce((width, item) => width + item.offsetWidth, 0)

export function initNavigation (nav, rightside) {
  const menus = document.getElementById('menus')
  const bodyWrap = document.getElementById('body-wrap')
  const fixedHeader = document.querySelector('#page-header.fixed')
  const headerWidth = contentWidth(document.querySelector('#blog-info > a')) + contentWidth(menus)

  const adjustMenu = () => {
    // Move the controls with their listeners intact when switching layouts.
    const dockTools = fixedHeader && window.innerWidth <= 900 && !bodyWrap.classList.contains('type-404')
    if (dockTools && rightside.parentNode !== nav) {
      nav.insertBefore(rightside, menus)
    } else if (!dockTools && rightside.parentNode === nav) {
      bodyWrap.after(rightside)
      document.getElementById('card-toc')?.classList.remove('open')
    }
    nav.classList.toggle('hide-menu', dockTools || window.innerWidth <= 768 || headerWidth > nav.offsetWidth - 120)
  }

  adjustMenu()
  nav.classList.add('show')
  window.addEventListener('resize', adjustMenu)
  initMobileMenu()
  initSubmenus()
}

function initMobileMenu () {
  const trigger = document.getElementById('toggle-menu')
  if (!trigger) return
  const menu = document.getElementById('sidebar-menus')
  const mask = document.getElementById('menu-mask')
  const closeButton = menu.querySelector('#close-mobile-menu')
  let isOpen = false

  const onKeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else {
      btf.trapFocus(event, menu)
    }
  }

  const open = () => {
    if (isOpen) return
    isOpen = true
    btf.overflowPaddingR.add('menu')
    btf.animateIn(mask, 'to_show 0.5s')
    menu.inert = false
    menu.classList.add('open')
    trigger.setAttribute('aria-expanded', 'true')
    closeButton.focus({ preventScroll: true })
    document.addEventListener('keydown', onKeydown)
  }

  const close = () => {
    if (!isOpen) return
    isOpen = false
    document.removeEventListener('keydown', onKeydown)
    trigger.setAttribute('aria-expanded', 'false')
    const focusTarget = btf.isHidden(trigger) ? document.querySelector('#blog-info > a') : trigger
    focusTarget?.focus({ preventScroll: true })
    menu.inert = true
    menu.classList.remove('open')
    btf.animateOut(mask, 'to_hide 0.5s')
    btf.overflowPaddingR.remove('menu')
  }

  trigger.addEventListener('click', open)
  closeButton.addEventListener('click', close)
  mask.addEventListener('click', close)
  window.addEventListener('resize', () => {
    if (isOpen && btf.isHidden(trigger)) close()
  })
}

function initSubmenus () {
  document.querySelectorAll('#sidebar-menus .site-page.group').forEach(button => {
    button.addEventListener('click', () => {
      const collapsed = button.classList.toggle('hide')
      button.setAttribute('aria-expanded', String(!collapsed))
    })
  })

  document.querySelectorAll('#nav .site-page.group').forEach(button => {
    const item = button.parentElement
    const setExpanded = expanded => button.setAttribute('aria-expanded', String(expanded))
    let pointerInside = false
    setExpanded(false)
    item.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return
      pointerInside = true
      setExpanded(true)
    })
    item.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse') return
      pointerInside = false
      if (!item.contains(document.activeElement)) setExpanded(false)
    })
    button.addEventListener('click', () => setExpanded(button.getAttribute('aria-expanded') !== 'true'))
    item.addEventListener('focusout', event => {
      if (!item.contains(event.relatedTarget) && !pointerInside) setExpanded(false)
    })
    item.addEventListener('keydown', event => {
      if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
        event.preventDefault()
        button.focus()
        setExpanded(false)
      }
    })
  })
}
