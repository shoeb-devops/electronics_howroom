'use client'

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { translateBnToEn } from '@/lib/i18nDictionary'

export type AppLanguage = 'bn' | 'en'

interface LanguageContextValue {
  lang: AppLanguage
  setLang: (lang: AppLanguage) => void
  toggleLang: () => void
  t: (bnText: string, enOverride?: string) => string
}

const STORAGE_KEY = 'royaltaj-lang'

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'bn',
  setLang: () => {},
  toggleLang: () => {},
  t: (bnText: string) => bnText,
})

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>('bn')

  const origTextMapRef = useRef(new WeakMap<Text, string>())
  const lastTranslatedTextMapRef = useRef(new WeakMap<Text, string>())
  const origAttrMapRef = useRef(new WeakMap<Element, Record<string, string>>())
  const lastTranslatedAttrMapRef = useRef(new WeakMap<Element, Record<string, string>>())
  const isApplyingRef = useRef(false)
  const observerRef = useRef<MutationObserver | null>(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved === 'en' || saved === 'bn') {
        setLangState(saved)
        document.documentElement.lang = saved
      }
    } catch {
      // Ignore storage access failures
    }
  }, [])

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
      document.documentElement.lang = next
    } catch {
      // Ignore storage errors
    }
  }, [])

  const toggleLang = useCallback(() => {
    setLang(lang === 'bn' ? 'en' : 'bn')
  }, [lang, setLang])

  const t = useCallback(
    (bnText: string, enOverride?: string) => {
      if (lang === 'bn') return bnText
      if (enOverride !== undefined) return enOverride
      return translateBnToEn(bnText)
    },
    [lang]
  )

  useEffect(() => {
    if (typeof document === 'undefined') return

    const origTextMap = origTextMapRef.current
    const lastTranslatedTextMap = lastTranslatedTextMapRef.current
    const origAttrMap = origAttrMapRef.current
    const lastTranslatedAttrMap = lastTranslatedAttrMapRef.current

    const shouldSkipNode = (node: Node | null): boolean => {
      const parent = node instanceof Element ? node : node?.parentElement
      if (!parent) return false
      const tag = parent.tagName
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return true
      return Boolean(parent.closest('[data-no-i18n="true"]'))
    }

    const applyEnglishToTextNode = (node: Text) => {
      if (shouldSkipNode(node)) return
      const cur = node.nodeValue ?? ''
      if (!cur) return

      const prevTranslated = lastTranslatedTextMap.get(node)
      // If React or code updated this node to something new, update stored original
      if (prevTranslated === undefined || cur !== prevTranslated) {
        origTextMap.set(node, cur)
      }

      const source = origTextMap.get(node) ?? cur
      if (!/[\u0980-\u09FF]/.test(source)) return

      const translated = translateBnToEn(source)
      if (translated !== cur) {
        node.nodeValue = translated
      }
      lastTranslatedTextMap.set(node, translated)
    }

    const applyEnglishToElementAttrs = (el: Element) => {
      if (shouldSkipNode(el)) return
      let origRec = origAttrMap.get(el) || {}
      let lastRec = lastTranslatedAttrMap.get(el) || {}

      for (const attr of TRANSLATABLE_ATTRS) {
        const cur = el.getAttribute(attr)
        if (!cur) continue
        if (lastRec[attr] === undefined || cur !== lastRec[attr]) {
          origRec = { ...origRec, [attr]: cur }
        }
        const source = origRec[attr] ?? cur
        if (!/[\u0980-\u09FF]/.test(source)) continue
        const translated = translateBnToEn(source)
        if (translated !== cur) {
          el.setAttribute(attr, translated)
        }
        lastRec = { ...lastRec, [attr]: translated }
      }

      if (Object.keys(origRec).length > 0) origAttrMap.set(el, origRec)
      if (Object.keys(lastRec).length > 0) lastTranslatedAttrMap.set(el, lastRec)
    }

    const restoreBengaliTree = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
      let current: Node | null = walker.currentNode
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          const tNode = current as Text
          const orig = origTextMap.get(tNode)
          const lastT = lastTranslatedTextMap.get(tNode)
          if (orig !== undefined && tNode.nodeValue === lastT) {
            tNode.nodeValue = orig
          }
          lastTranslatedTextMap.delete(tNode)
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          const el = current as Element
          const origRec = origAttrMap.get(el)
          const lastRec = lastTranslatedAttrMap.get(el)
          if (origRec && lastRec) {
            for (const attr of TRANSLATABLE_ATTRS) {
              if (origRec[attr] !== undefined && el.getAttribute(attr) === lastRec[attr]) {
                el.setAttribute(attr, origRec[attr])
              }
            }
            lastTranslatedAttrMap.delete(el)
          }
        }
        current = walker.nextNode()
      }
    }

    const translateTreeToEnglish = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
      let current: Node | null = walker.currentNode
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          applyEnglishToTextNode(current as Text)
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          applyEnglishToElementAttrs(current as Element)
        }
        current = walker.nextNode()
      }
    }

    // Disconnect any prior observer
    if (observerRef.current) {
      observerRef.current.disconnect()
      observerRef.current = null
    }

    isApplyingRef.current = true
    try {
      if (lang === 'en') {
        translateTreeToEnglish(document.body)
      } else {
        restoreBengaliTree(document.body)
      }
    } finally {
      isApplyingRef.current = false
    }

    if (lang !== 'en') {
      return
    }

    // Wrap native alert & confirm cleanly while English mode is active
    const nativeAlert = window.alert
    const nativeConfirm = window.confirm
    window.alert = (msg?: unknown) => nativeAlert(translateBnToEn(String(msg ?? '')))
    window.confirm = (msg?: string) => nativeConfirm(translateBnToEn(String(msg ?? '')))

    const observer = new MutationObserver((mutations) => {
      if (isApplyingRef.current) return
      isApplyingRef.current = true
      try {
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
            applyEnglishToTextNode(m.target as Text)
          } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
            applyEnglishToElementAttrs(m.target as Element)
          } else if (m.type === 'childList') {
            m.addedNodes.forEach((added) => {
              translateTreeToEnglish(added)
            })
          }
        }
      } finally {
        isApplyingRef.current = false
      }
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    })
    observerRef.current = observer

    return () => {
      observer.disconnect()
      observerRef.current = null
      window.alert = nativeAlert
      window.confirm = nativeConfirm
    }
  }, [lang])

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext)
}
