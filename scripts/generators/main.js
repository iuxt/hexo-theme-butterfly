'use strict'

const buildMain = require('../../lib/build-main')

hexo.extend.generator.register('butterfly-main', async () => ({
  path: 'js/main.js',
  data: await buildMain()
}))
