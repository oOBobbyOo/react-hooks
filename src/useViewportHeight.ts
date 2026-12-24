import { useState, useEffect, useCallback } from 'react'

import { debounce } from 'lodash-es'

interface ViewportHeight {
  height: number
  isKeyboardOpen: boolean
}

/**
 * 视口高度监听 hook（useViewportHeight）
 *
 * 解决移动端软键盘弹出时视口高度变化的问题：
 * - 优先监听 visualViewport 的 resize，能感知软键盘引起的视口变化
 * - 不支持 visualViewport 时降级为 window 的 resize / orientationchange
 * - 通过屏幕高度与当前视口高度的差值判断软键盘是否打开
 * - 同步写入 CSS 变量 --vh（当前视口高度的 1%），便于样式里使用 100vh 替代方案
 *
 * @returns { height: 当前视口高度(px), isKeyboardOpen: 软键盘是否打开 }
 */
const useViewportHeight = (): ViewportHeight => {
  // 初始值：SSR 环境下 window 不存在，兜底为 0，避免水合报错
  const [viewportHeight, setViewportHeight] = useState<ViewportHeight>(() => ({
    height: typeof window !== 'undefined' ? window.visualViewport?.height || window.innerHeight : 0,
    isKeyboardOpen: false,
  }))

  // 防抖更新函数：约 16ms 合并一次，避免 resize 高频触发导致频繁渲染
  const debouncedUpdate = useCallback(
    debounce(() => {
      // visualViewport 更准确，优先使用，否则退化为 innerHeight
      const currentHeight = window.visualViewport?.height || window.innerHeight
      // 通过屏幕高度与视口高度差值判断软键盘是否弹出（150px 为经验阈值，过滤地址栏等少量变化）
      const screenHeight = window.screen.height
      const heightDifference = screenHeight - currentHeight
      const isKeyboardOpen = heightDifference > 150

      setViewportHeight({
        height: currentHeight,
        isKeyboardOpen,
      })

      // 同步 CSS 变量 --vh，值为视口高度的 1%，配合 calc(var(--vh) * 100) 使用
      // 比 100vh 更可靠（移动端浏览器地址栏/软键盘会改变真实视口高度）
      document.documentElement.style.setProperty('--vh', `${currentHeight * 0.01}px`)
    }, 16), // 约 60fps
    [],
  )

  useEffect(() => {
    // SSR 环境下不执行
    if (typeof window === 'undefined') return

    // 挂载时先计算一次，保证初始 --vh 正确
    debouncedUpdate()

    // 优先监听 visualViewport（移动端软键盘弹出/收起时能触发）
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', debouncedUpdate)
      return () => {
        window.visualViewport?.removeEventListener('resize', debouncedUpdate)
        // 取消未执行的防抖回调，避免卸载后触发 setState
        debouncedUpdate.cancel()
      }
    }

    // 降级方案：监听窗口尺寸变化与横竖屏切换
    window.addEventListener('resize', debouncedUpdate)
    window.addEventListener('orientationchange', debouncedUpdate)

    return () => {
      window.removeEventListener('resize', debouncedUpdate)
      window.removeEventListener('orientationchange', debouncedUpdate)
      debouncedUpdate.cancel()
    }
  }, [debouncedUpdate])

  return viewportHeight
}

export default useViewportHeight
