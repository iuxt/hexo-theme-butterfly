# Butterfly 主题架构

## 修改入口

| 要修改的功能 | 入口 |
| --- | --- |
| 站点设置和默认值 | 博客根目录的 `_config.butterfly.yml` 覆盖主题的 `_config.yml`，`scripts/events/init.js` 用 `scripts/common/default_config.js` 补齐缺省项 |
| 页面结构 | `layout/includes/layout.pug` 决定页面类型和侧栏显示，`layout/includes/widget/index.pug` 组合侧栏卡片 |
| 归档、分类、标签 | `layout/includes/mixins/post-list.pug` 共用时间线、卡片和分页，各页面传入标题和布局选项 |
| 样式 | `source/css/index.styl` 引入页面、布局、标签和模式样式 |
| 浏览器配置 | `scripts/helpers/browser_config.js` 构造配置，`layout/includes/head/config*.pug` 用 `safeJSON` 输出 |
| 浏览器交互 | `source/js/_main/index.js` 组合各模块，`source/js/utils.js` 提供共享的 `btf` 方法 |
| 资源地址 | `scripts/events/cdn.js` 根据主题配置和 `plugins.yml` 生成 `theme.asset` |

## 数据与事件

`getBrowserConfig()` 的结果由 Hexo 缓存，供所有页面通过 `GLOBAL_CONFIG` 读取。依赖标题、页面类型、文章 front matter 或目录的值放入 `getBrowserPageConfig()`，每页生成独立的 `GLOBAL_CONFIG_SITE`。目录卡片和移动端目录按钮共用 `isToc`。

`DOMContentLoaded` 触发一次页面初始化。导航、右侧工具栏、滚动和页面信息分别由 `navigation.js`、`rightside.js`、`scroll.js` 和 `page.js` 管理。

`article.js` 在首次加载和 `hexo-blog-decrypt` 时处理正文。给正文添加交互时，事件监听器使用当前的 `signal`，观察器在信号中止时断开。对保留下来的节点，只创建一次工具栏、图片说明或表格容器。目录与网址锚点由 `headings.js` 处理，跳转前调用 `tabs.js` 展开嵌套标签页。瀑布流和图库通过 `grid.js` 共享 InfiniteGrid 的加载请求。

头图预加载和页头样式共用 `getHeaderBackground()` 返回的图片地址。正文、图库和说说通过 `btf.loadLightbox()` 初始化图片预览。页面有可预览的图片或手写的图库链接时才加载 Fancybox。动态插入图片后可再次调用该方法，已有的请求和事件绑定会复用。

## 构建与验证

在博客根目录安装依赖后，执行 `npm run server` 预览、`npm test` 跑回归测试、`npm run build` 生成站点。

Hexo 跳过以下划线开头的静态目录。`scripts/generators/main.js` 调用 `lib/build-main.js`，用 esbuild 将 `source/js/_main/` 中由入口引用的模块打包到 `js/main.js`。新增模块时直接用 `import` 引入，开发服务器会自动重新打包。浏览器行为测试使用同一构建函数。

开发时保持 `CDN.internal_provider: local`。如果自行托管脚本，请发布站点构建产物中的 `js/main.js`，并用 `CDN.option.main` 指向该地址。
