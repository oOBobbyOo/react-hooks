import { useEffect } from 'react'

/** html font-size 上下限（px）：视口过小/过大时钳制，避免 rem 值失控 */
const MIN_FONT_SIZE = 20
const MAX_FONT_SIZE = 200

/** 桌面端设计稿基准（1920 × 1080） */
const DESKTOP_WIDTH = 1920
const DESKTOP_HEIGHT = 1080

/** 移动端设计稿基准（750 × 1340），视口宽度 <= 750 时切换到此基准 */
const MOBILE_WIDTH = 750
const MOBILE_HEIGHT = 1340

/**
 * 页面形态：
 * - 'longpage'   长页式（默认）：各 section 纵向堆叠、总高不定，高度不参与缩放，
 *               仅按视口宽度换算（fontSize = 100 * clientWidth / baseWidth），
 *               此时 fit 参数不生效。
 * - 'fullscreen' 整屏式：视口高度参与缩放，页面按设计稿整屏呈现，
 *               铺满/完整策略由 fit 决定。
 */
export type RemPageMode = 'fullscreen' | 'longpage'

/**
 * 整屏式（pageMode: 'fullscreen'）的适配策略：
 * - 'cover'   铺满视口（默认）：内容永远填满屏幕，比例不匹配时超出的一边被裁掉，
 *             等价 background-size: cover。重要内容需远离视觉稿边缘留安全区。
 * - 'contain' 完整显示：整个设计稿始终完整可见，比例不匹配时长出的一边留白，
 *             等价 background-size: contain。需给页面/容器配背景色填充留白区。
 */
export type RemFitMode = 'cover' | 'contain'

/**
 * rem 自适应 hook（useAdaptiveRem）
 *
 * 桌面端设计稿基准：1920 × 1080
 * 移动端设计稿基准：750 × 1340（视口宽度 <= MOBILE_WIDTH 时切换）
 *
 * 均为 1rem = 设计稿 100px，即 CSS 里 0.01rem = 1px。
 *
 * pageMode: 'longpage'（默认）时高度不参与缩放：
 *   fontSize = 100 * clientWidth / baseWidth
 *
 * pageMode: 'fullscreen' 时高度参与缩放，fit 决定策略：
 *   cover   = 100 * max(clientWidth / baseWidth, clientHeight / baseHeight)
 *   （等价原始脚本的 if 虚增宽度写法：
 *      var _p = baseWidth / baseHeight;
 *      if (clientWidth / clientHeight < _p) clientWidth = _p * clientHeight;）
 *   contain = 100 * min(clientWidth / baseWidth, clientHeight / baseHeight)
 */
function useAdaptiveRem({
  pageMode = 'longpage',
  fit = 'cover',
}: {
  pageMode?: RemPageMode
  fit?: RemFitMode
} = {}) {
  useEffect(() => {
    const docEl = document.documentElement
    // 缓存上次写入的字号，值未变时跳过 style 写入（避免重复触发样式失效）
    let lastFontSize = ''

    const recalc = () => {
      const clientWidth = docEl.clientWidth

      // 视口宽度 <= MOBILE_WIDTH 视为移动端，切换到移动端设计稿基准
      const isMobile = clientWidth <= MOBILE_WIDTH
      const baseWidth = isMobile ? MOBILE_WIDTH : DESKTOP_WIDTH

      const setFontSize = (scale: number) => {
        const fontSize = Math.min(Math.max(100 * scale, MIN_FONT_SIZE), MAX_FONT_SIZE)
        const next = `${fontSize}px`
        if (next === lastFontSize) return
        lastFontSize = next
        docEl.style.fontSize = next
      }

      // 长页式：总高不定，高度不参与缩放，仅按宽度换算
      if (pageMode === 'longpage') {
        setFontSize(clientWidth / baseWidth)
        return
      }

      // 整屏式：宽高都参与，cover 取较大系数（铺满裁切），contain 取较小系数（完整留白）
      const clientHeight = docEl.clientHeight
      const baseHeight = isMobile ? MOBILE_HEIGHT : DESKTOP_HEIGHT

      setFontSize(
        fit === 'contain'
          ? Math.min(clientWidth / baseWidth, clientHeight / baseHeight)
          : Math.max(clientWidth / baseWidth, clientHeight / baseHeight),
      )
    }

    // rAF 合并：同帧内多次触发（拖拽窗口等）只执行一次 recalc。
    // rAF 回调在本帧渲染步骤前执行，字号跟随无延迟；recalc 幂等且轻量，
    // 此合并主要防止未来 recalc 变复杂后重复执行变贵。
    let rafId = 0
    const requestRecalc = () => {
      if (rafId) return
      rafId = requestAnimationFrame(() => {
        rafId = 0
        recalc()
      })
    }

    recalc()
    window.addEventListener('resize', requestRecalc, false)
    window.addEventListener('orientationchange', requestRecalc, false)
    // 从 bfcache（前进/后退）恢复页面时不会触发 resize，靠 pageshow 兜底
    window.addEventListener('pageshow', requestRecalc, false)
    // load 兜底资源加载完成后滚动条出现导致的视口宽度变化（pageshow 首次加载时也会跟在 load 后触发，双重保险）
    window.addEventListener('load', requestRecalc, false)

    return () => {
      window.removeEventListener('resize', requestRecalc, false)
      window.removeEventListener('orientationchange', requestRecalc, false)
      window.removeEventListener('pageshow', requestRecalc, false)
      window.removeEventListener('load', requestRecalc, false)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [fit, pageMode])
}

export default useAdaptiveRem
