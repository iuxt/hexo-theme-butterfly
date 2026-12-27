'use strict'

function localSearchConfig ({ theme, config, url_for, _p }) {
  if (theme.search.use !== 'local_search') return

  const { CDN, preload, top_n_per_article, pagination, unescape } = theme.search.local_search
  return {
    path: CDN || url_for(config.search?.path || 'search.xml', { relative: false }),
    preload,
    top_n_per_article,
    unescape,
    pagination: {
      enable: pagination?.enable,
      hitsPerPage: pagination?.hitsPerPage
    },
    languages: {
      hits_empty: _p('search.local_search.hits_empty'),
      hits_stats: _p('search.local_search.hits_stats')
    }
  }
}

function copyrightConfig ({ theme, config, _p }) {
  if (!theme.copy.enable || !theme.copy.copyright.enable) return

  return {
    limitCount: theme.copy.copyright.limit_count,
    languages: {
      author: _p('copy_copyright.author') + ': ' + config.author,
      link: _p('copy_copyright.link') + ': ',
      source: _p('copy_copyright.source') + ': ' + config.title,
      info: _p('copy_copyright.info')
    }
  }
}

// This partial is cached across pages. Keep page-specific values in getBrowserPageConfig.
hexo.extend.helper.register('getBrowserConfig', function () {
  const { theme, config, _p } = this
  const { copy, language, height_limit, fullpage, macStyle } = theme.code_blocks

  return {
    root: config.root,
    localSearch: localSearchConfig(this),
    highlight: {
      plugin: config.syntax_highlighter || (config.highlight?.enable ? 'highlight.js' : null),
      highlightCopy: copy,
      highlightLang: language,
      highlightHeightLimit: height_limit,
      highlightFullpage: fullpage,
      highlightMacStyle: macStyle
    },
    copy: {
      success: _p('copy.success'),
      error: _p('copy.error'),
      noSupport: _p('copy.noSupport')
    },
    relativeDate: {
      homepage: theme.post_meta.page.date_format === 'relative',
      post: theme.post_meta.post.date_format === 'relative'
    },
    runtime: theme.aside.card_webinfo.runtime_date ? _p('aside.card_webinfo.runtime.unit') : '',
    dateSuffix: {
      just: _p('date_suffix.just'),
      min: _p('date_suffix.min'),
      hour: _p('date_suffix.hour'),
      day: _p('date_suffix.day'),
      month: _p('date_suffix.month')
    },
    copyright: copyrightConfig(this),
    lightbox: theme.lightbox || 'null',
    fancybox: theme.lightbox === 'fancybox' ? {
      js: this.url_for(theme.asset.fancybox),
      css: this.url_for(theme.asset.fancybox_css)
    } : undefined,
    infinitegrid: {
      js: this.url_for(theme.asset.egjs_infinitegrid),
      buttonText: _p('load_more')
    },
    isPhotoFigcaption: theme.photofigcaption,
    isAnchor: theme.anchor.auto_update || false,
    percent: {
      toc: theme.toc.scroll_percent,
      rightside: theme.rightside_scroll_percent
    },
    autoDarkmode: theme.darkmode.enable && theme.darkmode.autoChangeMode === 1
  }
})

function showToc ({ theme, page, toc }, pageType) {
  const defaultEnabled = (pageType === 'post' || pageType === 'page') && theme.toc[pageType]
  const enabled = typeof page.toc === 'boolean' ? page.toc : defaultEnabled
  return enabled && (toc(page.content) !== '' || page.encrypt === true)
}

hexo.extend.helper.register('getBrowserPageConfig', function (title, pageType, showAside) {
  const { theme, page } = this
  const { shrink } = theme.code_blocks
  const pageShrink = typeof page.highlight_shrink === 'boolean' ? page.highlight_shrink : shrink
  return {
    title,
    isHighlightShrink: shrink === 'none' ? undefined : pageShrink,
    isToc: showAside && showToc(this, pageType),
    pageType: page.type === 'shuoshuo' ? 'shuoshuo' : pageType
  }
})
