(() => {
  const animationEndHandlers = new WeakMap()
  const clearAnimationHandler = ele => {
    const handler = animationEndHandlers.get(ele)
    if (handler) ele.removeEventListener('animationend', handler)
    animationEndHandlers.delete(ele)
  }

  const gallerySelector = '[data-fancybox="gallery"]'
  let fancyboxRequest

  function bindFancybox () {
    Fancybox.bind(gallerySelector, {
      Hash: false,
      Carousel: {
        transition: 'slide',
        Thumbs: {
          showOnStart: false
        },
        Toolbar: {
          display: {
            left: ['counter'],
            middle: [
              'zoomIn',
              'zoomOut',
              'toggle1to1',
              'rotateCCW',
              'rotateCW',
              'flipX',
              'flipY',
              'reset'
            ],
            right: ['autoplay', 'thumbs', 'close']
          }
        },
        Zoomable: {
          Panzoom: {
            maxScale: 4
          }
        }
      }
    })
    window.fancyboxRun = true
  }

  const btfFn = {
    debounce: (func, wait = 0, immediate = false) => {
      let timeout
      return (...args) => {
        const later = () => {
          timeout = null
          if (!immediate) func(...args)
        }
        const callNow = immediate && !timeout
        clearTimeout(timeout)
        timeout = setTimeout(later, wait)
        if (callNow) func(...args)
      }
    },

    throttle: (func, wait, options = {}) => {
      let timeout, args
      let previous = 0

      const later = () => {
        previous = options.leading === false ? 0 : new Date().getTime()
        timeout = null
        func(...args)
        if (!timeout) args = null
      }

      return (...params) => {
        const now = new Date().getTime()
        if (!previous && options.leading === false) previous = now
        const remaining = wait - (now - previous)
        args = params

        if (remaining <= 0 || remaining > wait) {
          if (timeout) {
            clearTimeout(timeout)
            timeout = null
          }
          previous = now
          func(...args)
          if (!timeout) args = null
        } else if (!timeout && options.trailing !== false) {
          timeout = setTimeout(later, remaining)
        }
      }
    },

    overflowPaddingR: (() => {
      const locks = new Set()
      let restore = () => {}
      return {
        add: (owner = 'default') => {
          if (locks.has(owner)) return
          if (locks.size === 0) {
            const html = document.documentElement
            const body = document.body
            const menu = document.querySelector('#page-header.nav-fixed #menus')
            const width = Math.max(0, window.innerWidth - html.clientWidth)
            const htmlOverflow = html.style.overflow
            const bodyOverflow = body.style.overflow
            const bodyPadding = body.style.paddingRight
            const menuPadding = menu?.style.paddingRight
            if (width > 0) {
              body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + width}px`
              if (menu) menu.style.paddingRight = `${parseFloat(getComputedStyle(menu).paddingRight) + width}px`
            }
            html.style.overflow = 'hidden'
            body.style.overflow = 'hidden'
            restore = () => {
              html.style.overflow = htmlOverflow
              body.style.overflow = bodyOverflow
              body.style.paddingRight = bodyPadding
              if (menu) menu.style.paddingRight = menuPadding
            }
          }
          locks.add(owner)
        },
        remove: (owner = 'default') => {
          if (locks.delete(owner) && locks.size === 0) restore()
        }
      }
    })(),

    trapFocus: (event, container) => {
      if (event.key !== 'Tab') return
      const focusable = Array.from(container.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'))
        .filter(el => el.tabIndex >= 0 && !el.disabled && !el.closest('[inert]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
      if (focusable.length === 0) {
        event.preventDefault()
        container.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (!container.contains(active) || active === container || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target.focus()
      }
    },

    setupSearchDialog: (root, input, onOpen = () => {}) => {
      const trigger = document.querySelector('#search-button > .search')
      const dialog = root.querySelector('.search-dialog')
      const mask = root.querySelector('#search-mask')
      let isOpen = false
      let focusTimer

      const updateHeight = () => {
        dialog.style.setProperty('--search-height', `${window.visualViewport?.height || window.innerHeight}px`)
      }
      const close = () => {
        if (!isOpen) return
        isOpen = false
        clearTimeout(focusTimer)
        document.removeEventListener('keydown', onKeydown)
        window.removeEventListener('resize', updateHeight)
        window.visualViewport?.removeEventListener('resize', updateHeight)
        trigger.setAttribute('aria-expanded', 'false')
        trigger.focus({ preventScroll: true })
        dialog.inert = true
        btf.overflowPaddingR.remove('search')
        btf.animateOut(dialog, 'search_close .5s')
        btf.animateOut(mask, 'to_hide 0.5s')
      }
      const onKeydown = event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          close()
        } else {
          btf.trapFocus(event, dialog)
        }
      }
      const open = () => {
        if (isOpen) return
        isOpen = true
        btf.overflowPaddingR.add('search')
        trigger.setAttribute('aria-expanded', 'true')
        dialog.inert = false
        btf.animateIn(mask, 'to_show 0.5s')
        btf.animateIn(dialog, 'titleScale 0.5s')
        input.focus({ preventScroll: true })
        // Mobile browsers may defer focus until the opening animation has started.
        focusTimer = setTimeout(() => {
          if (isOpen && !dialog.contains(document.activeElement)) input.focus({ preventScroll: true })
        }, 300)
        document.addEventListener('keydown', onKeydown)
        updateHeight()
        window.addEventListener('resize', updateHeight)
        window.visualViewport?.addEventListener('resize', updateHeight)
        onOpen()
      }

      trigger.addEventListener('click', open)
      root.querySelector('.search-close-button').addEventListener('click', close)
      mask.addEventListener('click', close)
    },

    diffDate: (inputDate, more = false) => {
      const dateNow = new Date()
      const datePost = new Date(inputDate)
      const diffMs = dateNow - datePost
      const diffSec = diffMs / 1000
      const diffMin = diffSec / 60
      const diffHour = diffMin / 60
      const diffDay = diffHour / 24
      const diffMonth = diffDay / 30
      const { dateSuffix } = GLOBAL_CONFIG

      if (!more) return Math.floor(diffDay)

      if (diffMonth > 12) return datePost.toISOString().slice(0, 10)
      if (diffMonth >= 1) return `${Math.floor(diffMonth)} ${dateSuffix.month}`
      if (diffDay >= 1) return `${Math.floor(diffDay)} ${dateSuffix.day}`
      if (diffHour >= 1) return `${Math.floor(diffHour)} ${dateSuffix.hour}`
      if (diffMin >= 1) return `${Math.floor(diffMin)} ${dateSuffix.min}`
      return dateSuffix.just
    },

    scrollToDest: (pos, time = 500) => {
      const currentPos = window.scrollY
      const isNavFixed = document.getElementById('page-header').classList.contains('fixed')
      if (currentPos > pos || isNavFixed) pos = pos - 70

      if ('scrollBehavior' in document.documentElement.style) {
        window.scrollTo({
          top: pos,
          behavior: 'smooth'
        })
        return
      }

      const startTime = performance.now()
      const animate = currentTime => {
        const timeElapsed = currentTime - startTime
        const progress = Math.min(timeElapsed / time, 1)
        window.scrollTo(0, currentPos + (pos - currentPos) * progress)
        if (progress < 1) {
          requestAnimationFrame(animate)
        }
      }
      requestAnimationFrame(animate)
    },

    animateIn: (ele, animation) => {
      clearAnimationHandler(ele)
      ele.style.display = 'block'
      ele.style.animation = animation
    },

    animateOut: (ele, animation) => {
      clearAnimationHandler(ele)
      const handleAnimationEnd = event => {
        if (event.target !== ele) return
        ele.style.display = ''
        ele.style.animation = ''
        clearAnimationHandler(ele)
      }
      animationEndHandlers.set(ele, handleAnimationEnd)
      ele.addEventListener('animationend', handleAnimationEnd)
      ele.style.animation = animation
    },

    wrap: (selector, eleType, options) => {
      const createEle = document.createElement(eleType)
      for (const [key, value] of Object.entries(options)) {
        createEle.setAttribute(key, value)
      }
      selector.parentNode.insertBefore(createEle, selector)
      createEle.appendChild(selector)
    },

    isHidden: ele => ele.offsetHeight === 0 && ele.offsetWidth === 0,

    getEleTop: ele => ele.getBoundingClientRect().top + window.scrollY,

    loadLightbox: elements => {
      if (GLOBAL_CONFIG.lightbox !== 'fancybox') return

      elements.forEach(image => {
        if (image.closest('a') || image.classList.contains('no-lightbox')) return

        const dataSrc = image.dataset.lazySrc || image.src
        const dataCaption = image.title || image.alt || ''
        btf.wrap(image, 'a', {
          href: dataSrc,
          'data-fancybox': 'gallery',
          'data-caption': dataCaption,
          'data-thumb': dataSrc
        })
      })

      if (window.fancyboxRun || fancyboxRequest) return fancyboxRequest
      if (typeof Fancybox !== 'undefined') return bindFancybox()
      if (!document.querySelector(gallerySelector)) return

      // Article, gallery and decrypted images share a delegated binding.
      // The links still open the originals if either asset fails to load.
      const { js, css } = GLOBAL_CONFIG.fancybox
      fancyboxRequest = Promise.all([btf.getScript(js), btf.getCSS(css)])
        .then(bindFancybox)
        .catch(error => console.error('Failed to load Fancybox:', error))
      return fancyboxRequest
    },

    setLoading: {
      add: ele => {
        const html = `
        <div class="loading-container">
          <div class="loading-item">
            <div></div><div></div><div></div><div></div><div></div>
          </div>
        </div>
      `
        ele.insertAdjacentHTML('afterend', html)
      },
      remove: ele => {
        ele.nextElementSibling.remove()
      }
    },

    updateAnchor: anchor => {
      if (anchor !== window.location.hash) {
        if (!anchor) anchor = location.pathname + location.search
        const title = GLOBAL_CONFIG_SITE.title
        window.history.replaceState({
          url: location.href,
          title
        }, title, anchor)
      }
    },

    getScrollPercent: (() => {
      let docHeight, winHeight, headerHeight, contentMath

      return (currentTop, ele) => {
        if (!docHeight || ele.clientHeight !== docHeight) {
          docHeight = ele.clientHeight
          winHeight = window.innerHeight
          headerHeight = ele.offsetTop
          contentMath = Math.max(docHeight - winHeight, document.documentElement.scrollHeight - winHeight)
        }

        const scrollPercent = (currentTop - headerHeight) / contentMath
        return Math.max(0, Math.min(100, Math.round(scrollPercent * 100)))
      }
    })()
  }

  window.btf = { ...window.btf, ...btfFn }
})()
