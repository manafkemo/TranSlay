import { useState, useEffect, useRef, useCallback } from "react";
import {
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  CornerUpLeft,
  History,
  Keyboard,
  LogOut,
  Plus,
  Search,
  Settings,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  X
} from "lucide-react";
import {
  LANGUAGE_MAP,
  detectLanguage,
  translateWithAppsScript,
  translateWithGemini,
  translateWithGoogleDetailed
} from "./translationService";

const BOT_IMAGE_SRC = "./translays-bot.png";

const SHORT_LANG_LABELS = {
  auto: "Auto",
  en: "English",
  ar: "Arabic"
};

const formatShortcutDisplay = (shortcutStr) => {
  if (!shortcutStr) return "";
  return shortcutStr
    .replace(/ControlLeft/g, "L-Ctrl")
    .replace(/ControlRight/g, "R-Ctrl")
    .replace(/AltLeft/g, "L-Alt")
    .replace(/AltRight/g, "R-Alt")
    .replace(/ShiftLeft/g, "L-Shift")
    .replace(/ShiftRight/g, "R-Shift")
    .replace(/MetaLeft/g, "L-Win")
    .replace(/MetaRight/g, "R-Win")
    .replace(/Control/g, "Ctrl")
    .replace(/Super/g, "Win")
    .replace(/Key/g, "")
    .replace(/Digit/g, "")
    .split("+")
    .join(" + ");
};

const loadStoredMessages = () => {
  try {
    const raw = localStorage.getItem("translay_messages");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m) => m && m.id && m.status !== "translating").slice(-50);
  } catch {
    return [];
  }
};

const loadStoredHistory = () => {
  try {
    const raw = localStorage.getItem("translay_history");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((h) => h && h.id && h.translatedText).slice(0, 500);
  } catch {
    return [];
  }
};

const formatHistoryTime = (isoString) => {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    return d.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
};

export default function App() {
  const isElectron = Boolean(window.electron?.isElectron);

  // --- Dock & Mascot Tab States ---
  const [isExpanded, setIsExpanded] = useState(true);
  const [dockSide, setDockSide] = useState("right");
  const [isRevealed, setIsRevealed] = useState(false);
  const [isDraggingTab, setIsDraggingTab] = useState(false);
  const [isMascotReacting, setIsMascotReacting] = useState(false);

  // --- Translation Preferences ---
  const [sourceLang, setSourceLang] = useState(
    () => localStorage.getItem("sourceLang") || "auto"
  );
  const [targetLang, setTargetLang] = useState(
    () => localStorage.getItem("targetLang") || "ar"
  );
  const [provider, setProvider] = useState(
    () => localStorage.getItem("provider") || "google"
  );
  const [geminiKey, setGeminiKey] = useState(
    () => localStorage.getItem("geminiKey") || ""
  );
  const [appsScriptUrl, setAppsScriptUrl] = useState(
    () => localStorage.getItem("appsScriptUrl") || ""
  );

  // --- Behavior & Shortcuts ---
  const [globalShortcut, setGlobalShortcut] = useState(
    () => localStorage.getItem("translay_globalShortcut") || "Alt+Space"
  );
  const [autoCaptureClipboard, setAutoCaptureClipboard] = useState(() => {
    const saved = localStorage.getItem("translay_autoCapture");
    return saved !== null ? saved === "true" : true;
  });
  const [autoTranslateClipboard, setAutoTranslateClipboard] = useState(() => {
    const saved = localStorage.getItem("translay_autoTranslateClipboard");
    return saved === "true";
  });
  const [collapseOnBlur, setCollapseOnBlur] = useState(() => {
    const saved = localStorage.getItem("translay_collapseOnBlur");
    return saved === "true";
  });
  const [openAtStartup, setOpenAtStartup] = useState(false);

  // --- Chat Feed, Local History & Input State ---
  const [messages, setMessages] = useState(loadStoredMessages);
  const [history, setHistory] = useState(loadStoredHistory);
  const [localDataPath, setLocalDataPath] = useState("");
  const [inputText, setInputText] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  // --- Modals & Dropdowns ---
  const [activeDropdown, setActiveDropdown] = useState(null); // "source" | "target" | null
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState("general");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState("");
  const [menuSelectedIndex, setMenuSelectedIndex] = useState(0);
  const [isQuitConfirmOpen, setIsQuitConfirmOpen] = useState(false);
  const [appVersion, setAppVersion] = useState("1.0.2");
  const [updateState, setUpdateState] = useState({ status: "idle" });

  // --- Temp Settings Form State ---
  const [tempProvider, setTempProvider] = useState(provider);
  const [tempGeminiKey, setTempGeminiKey] = useState(geminiKey);
  const [tempAppsScriptUrl, setTempAppsScriptUrl] = useState(appsScriptUrl);
  const [tempDockSide, setTempDockSide] = useState(dockSide);
  const [tempGlobalShortcut, setTempGlobalShortcut] = useState(globalShortcut);
  const [tempAutoCapture, setTempAutoCapture] = useState(autoCaptureClipboard);
  const [tempAutoTranslate, setTempAutoTranslate] = useState(autoTranslateClipboard);
  const [tempCollapseOnBlur, setTempCollapseOnBlur] = useState(collapseOnBlur);
  const [tempOpenAtStartup, setTempOpenAtStartup] = useState(openAtStartup);
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [recordingText, setRecordingText] = useState("");

  // --- Refs ---
  const inputRef = useRef(null);
  const feedEndRef = useRef(null);
  const dropdownRef = useRef(null);
  const menuSearchRef = useRef(null);
  const tabColumnRef = useRef(null);
  const historySearchRef = useRef(null);
  const hasHydratedLocalRef = useRef(!window.electron?.loadLocalData);
  const hideTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const reactTimerRef = useRef(null);
  const lastIgnoreMouseRef = useRef(null);
  const tabDragRef = useRef({
    active: false,
    startY: 0,
    movedY: false
  });

  const heldModifiersRef = useRef({
    ControlLeft: false,
    ControlRight: false,
    AltLeft: false,
    AltRight: false,
    ShiftLeft: false,
    ShiftRight: false,
    MetaLeft: false,
    MetaRight: false
  });

  const providerRef = useRef(provider);
  const sourceLangRef = useRef(sourceLang);
  const targetLangRef = useRef(targetLang);
  const geminiKeyRef = useRef(geminiKey);
  const appsScriptUrlRef = useRef(appsScriptUrl);
  const autoCaptureRef = useRef(autoCaptureClipboard);
  const autoTranslateRef = useRef(autoTranslateClipboard);
  const isExpandedRef = useRef(isExpanded);
  const isRevealedRef = useRef(isRevealed);
  const dockSideRef = useRef(dockSide);

  useEffect(() => {
    providerRef.current = provider;
    sourceLangRef.current = sourceLang;
    targetLangRef.current = targetLang;
    geminiKeyRef.current = geminiKey;
    appsScriptUrlRef.current = appsScriptUrl;
    autoCaptureRef.current = autoCaptureClipboard;
    autoTranslateRef.current = autoTranslateClipboard;
    isExpandedRef.current = isExpanded;
    isRevealedRef.current = isRevealed;
    dockSideRef.current = dockSide;
  }, [
    provider,
    sourceLang,
    targetLang,
    geminiKey,
    appsScriptUrl,
    autoCaptureClipboard,
    autoTranslateClipboard,
    isExpanded,
    isRevealed,
    dockSide
  ]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  }, []);

  const triggerMascotReaction = useCallback(() => {
    setIsMascotReacting(true);
    if (reactTimerRef.current) clearTimeout(reactTimerRef.current);
    reactTimerRef.current = setTimeout(() => {
      setIsMascotReacting(false);
    }, 480);
  }, []);

  const syncMousePassThrough = useCallback((ignore) => {
    if (!window.electron?.setIgnoreMouseEvents) return;
    if (lastIgnoreMouseRef.current === ignore) return;
    lastIgnoreMouseRef.current = ignore;
    window.electron.setIgnoreMouseEvents(
      ignore,
      ignore ? { forward: true } : undefined
    );
  }, []);

  const focusAndResizeInput = useCallback(() => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 104)}px`;
    });
  }, []);

  // --- Core Translation Submission ---
  const submitTranslation = useCallback(
    async (rawText, overrideSource, overrideTarget) => {
      const trimmed = (rawText ?? "").trim();
      if (!trimmed) return;

      const src = overrideSource || sourceLangRef.current;
      const tgt = overrideTarget || targetLangRef.current;
      const activeProvider = providerRef.current;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setMessages((prev) => [
        ...prev.slice(-49),
        {
          id,
          sourceText: trimmed,
          translatedText: "",
          sourceLang: src,
          detectedLang: null,
          targetLang: tgt,
          status: "translating",
          error: ""
        }
      ]);

      try {
        let translated = "";
        let detectedLang = src;

        if (activeProvider === "google") {
          const res = await translateWithGoogleDetailed(trimmed, src, tgt);
          translated = res.text;
          detectedLang = res.detectedLang || src;
        } else if (activeProvider === "appsScript") {
          translated = await translateWithAppsScript(
            trimmed,
            src,
            tgt,
            appsScriptUrlRef.current
          );
        } else if (activeProvider === "gemini") {
          translated = await translateWithGemini(
            trimmed,
            src,
            tgt,
            geminiKeyRef.current
          );
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  translatedText: translated,
                  detectedLang,
                  status: "done",
                  error: ""
                }
              : m
          )
        );

        if (translated) {
          setHistory((prev) => [
            {
              id,
              sourceText: trimmed,
              translatedText: translated,
              sourceLang: src,
              detectedLang,
              targetLang: tgt,
              provider: activeProvider,
              createdAt: new Date().toISOString()
            },
            ...prev.slice(0, 499)
          ]);
        }
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  status: "error",
                  error: err?.message || "Translation failed."
                }
              : m
          )
        );
      }
    },
    []
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealTab = useCallback(() => {
    clearHideTimer();
    if (!isRevealedRef.current) {
      setIsRevealed(true);
      triggerMascotReaction();
    }
  }, [clearHideTimer, triggerMascotReaction]);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      if (!isExpandedRef.current && !tabDragRef.current.active) {
        setIsRevealed(false);
        syncMousePassThrough(true);
      }
    }, 600);
  }, [clearHideTimer, syncMousePassThrough]);

  useEffect(() => {
    return () => clearHideTimer();
  }, [clearHideTimer]);

  // --- Expand / Collapse Sidebar ---
  const expandSidebar = useCallback(
    async ({ clearChatSession = false } = {}) => {
      clearHideTimer();
      triggerMascotReaction();
      setIsRevealed(true);
      setIsExpanded(true);
      syncMousePassThrough(false);

      if (clearChatSession) {
        setMessages([]);
        localStorage.removeItem("translay_messages");
        setInputText("");
      }

      if (window.electron) {
        const state = await window.electron.setExpanded(true);
        if (state?.dockSide) setDockSide(state.dockSide);
      }
      focusAndResizeInput();
    },
    [clearHideTimer, focusAndResizeInput, syncMousePassThrough, triggerMascotReaction]
  );

  const collapseSidebar = useCallback(async () => {
    clearHideTimer();
    triggerMascotReaction();
    setActiveDropdown(null);
    setIsHistoryOpen(false);
    setIsSettingsOpen(false);
    setIsMenuOpen(false);
    setIsQuitConfirmOpen(false);
    setIsExpanded(false);
    setIsRevealed(false);
    if (window.electron) {
      await window.electron.setExpanded(false);
      syncMousePassThrough(true);
    }
  }, [clearHideTimer, syncMousePassThrough, triggerMascotReaction]);

  const toggleSidebar = useCallback(() => {
    if (isExpandedRef.current) {
      collapseSidebar();
    } else {
      expandSidebar();
    }
  }, [collapseSidebar, expandSidebar]);

  const startNewSession = useCallback(
    (e) => {
      if (e) {
        e.stopPropagation();
      }
      if (isExpandedRef.current) {
        setMessages([]);
        localStorage.removeItem("translay_messages");
        setInputText("");
        showToast("New translation session");
        focusAndResizeInput();
      } else {
        expandSidebar({ clearChatSession: true });
      }
    },
    [expandSidebar, focusAndResizeInput, showToast]
  );

  // --- Electron Click-Through & Auto-Hide Edge Peek Hit Testing ---
  useEffect(() => {
    if (!window.electron?.setIgnoreMouseEvents) return undefined;

    if (
      isQuitConfirmOpen ||
      isHistoryOpen ||
      isSettingsOpen ||
      isMenuOpen ||
      activeDropdown ||
      isDraggingTab
    ) {
      clearHideTimer();
      syncMousePassThrough(false);
      return undefined;
    }

    const handleMouseMove = (e) => {
      if (tabDragRef.current.active) {
        clearHideTimer();
        syncMousePassThrough(false);
        return;
      }

      if (isExpandedRef.current) {
        const hitInteractive =
          e.target instanceof Element &&
          Boolean(e.target.closest("[data-interactive='true']"));
        syncMousePassThrough(!hitInteractive);
        return;
      }

      const colEl = tabColumnRef.current;
      if (!colEl) {
        syncMousePassThrough(true);
        return;
      }

      const rect = colEl.getBoundingClientRect();
      const inVertical = e.clientY >= rect.top - 2 && e.clientY <= rect.bottom + 2;

      if (!isRevealedRef.current) {
        // In Hidden/Peek state: ONLY the 12px flush edge sliver captures hover
        const inEdgeSliver =
          dockSideRef.current === "right"
            ? e.clientX >= window.innerWidth - 12
            : e.clientX <= 12;

        if (inVertical && inEdgeSliver) {
          revealTab();
          syncMousePassThrough(false);
        } else {
          syncMousePassThrough(true);
        }
      } else {
        // In Revealed state: full 52px tab stays interactive; leaving restores pass-through & schedules 600ms hide
        const inRevealedTab =
          inVertical &&
          (dockSideRef.current === "right"
            ? e.clientX >= rect.left - 2
            : e.clientX <= rect.right + 2);

        if (inRevealedTab) {
          clearHideTimer();
          syncMousePassThrough(false);
        } else {
          syncMousePassThrough(true);
          scheduleHide();
        }
      }
    };

    const handleMouseLeave = () => {
      if (!tabDragRef.current.active && !isExpandedRef.current) {
        syncMousePassThrough(true);
        scheduleHide();
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.documentElement.removeEventListener(
        "mouseleave",
        handleMouseLeave
      );
    };
  }, [
    isExpanded,
    isQuitConfirmOpen,
    isHistoryOpen,
    isSettingsOpen,
    isMenuOpen,
    activeDropdown,
    isDraggingTab,
    clearHideTimer,
    revealTab,
    scheduleHide,
    syncMousePassThrough
  ]);

  // --- Electron Integration & Local Disk Hydration ---
  useEffect(() => {
    if (!window.electron) return undefined;

    if (typeof window.electron.getDataPath === "function") {
      window.electron.getDataPath().then((p) => {
        if (p) setLocalDataPath(p);
      });
    }

    if (typeof window.electron.loadLocalData === "function") {
      window.electron
        .loadLocalData()
        .then((saved) => {
          if (saved && typeof saved === "object") {
            const s = saved.settings || {};
            if (s.sourceLang) setSourceLang(s.sourceLang);
            if (s.targetLang) setTargetLang(s.targetLang);
            if (s.provider) setProvider(s.provider);
            if (typeof s.geminiKey === "string") setGeminiKey(s.geminiKey);
            if (typeof s.appsScriptUrl === "string")
              setAppsScriptUrl(s.appsScriptUrl);
            if (typeof s.autoCaptureClipboard === "boolean")
              setAutoCaptureClipboard(s.autoCaptureClipboard);
            if (typeof s.autoTranslateClipboard === "boolean")
              setAutoTranslateClipboard(s.autoTranslateClipboard);
            if (typeof s.collapseOnBlur === "boolean") {
              setCollapseOnBlur(s.collapseOnBlur);
              window.electron.setCollapseOnBlur(s.collapseOnBlur);
            }
            if (s.dockSide === "left" || s.dockSide === "right") {
              setDockSide(s.dockSide);
              setTempDockSide(s.dockSide);
              window.electron.setDockSide(s.dockSide);
            }
            if (s.globalShortcut) {
              setGlobalShortcut(s.globalShortcut);
              window.electron.setGlobalShortcut(s.globalShortcut);
            }
            if (Array.isArray(saved.messages)) {
              setMessages(
                saved.messages
                  .filter((m) => m && m.id && m.status !== "translating")
                  .slice(-50)
              );
            }
            if (Array.isArray(saved.history)) {
              setHistory(
                saved.history
                  .filter((h) => h && h.id && h.translatedText)
                  .slice(0, 500)
              );
            }
          }
        })
        .finally(() => {
          hasHydratedLocalRef.current = true;
        });
    } else {
      hasHydratedLocalRef.current = true;
    }

    window.electron.getDockState().then((state) => {
      if (!state) return;
      setIsExpanded(Boolean(state.isExpanded));
      syncMousePassThrough(!state.isExpanded);
      if (state.dockSide) {
        setDockSide(state.dockSide);
        setTempDockSide(state.dockSide);
      }
    });

    if (typeof window.electron.getAppVersion === "function") {
      window.electron.getAppVersion().then((v) => {
        if (v) setAppVersion(v);
      });
    }

    const unsubUpdate =
      typeof window.electron.onUpdateStatus === "function"
        ? window.electron.onUpdateStatus((payload) => {
            if (payload) setUpdateState(payload);
          })
        : null;

    window.electron.getStartupStatus().then((status) => {
      setOpenAtStartup(Boolean(status));
      setTempOpenAtStartup(Boolean(status));
    });

    window.electron.setCollapseOnBlur(collapseOnBlur);

    const savedCustom = localStorage.getItem("translay_globalShortcut");
    if (savedCustom) {
      window.electron.setGlobalShortcut(savedCustom).then((ok) => {
        if (!ok) {
          window.electron.getGlobalShortcut().then((active) => {
            if (active) setGlobalShortcut(active);
          });
        }
      });
    } else {
      window.electron.getGlobalShortcut().then((active) => {
        if (active) setGlobalShortcut(active);
      });
    }

    const unsubDock = window.electron.onDockStateChange((payload) => {
      if (!payload) return;
      const nextExp = Boolean(payload.isExpanded);
      setIsExpanded(nextExp);
      syncMousePassThrough(!nextExp);

      if (payload.dockSide) {
        setDockSide(payload.dockSide);
      }
      if (!nextExp) {
        clearHideTimer();
        setIsRevealed(false);
        setActiveDropdown(null);
        setIsHistoryOpen(false);
        setIsSettingsOpen(false);
        setIsMenuOpen(false);
        setIsQuitConfirmOpen(false);
        return;
      }

      clearHideTimer();
      setIsRevealed(true);

      if (payload.fromHotkey && payload.capturedText && autoCaptureRef.current) {
        if (autoTranslateRef.current) {
          submitTranslation(payload.capturedText);
        } else {
          setInputText(payload.capturedText);
          requestAnimationFrame(() => {
            if (inputRef.current) {
              inputRef.current.focus();
              inputRef.current.select();
              inputRef.current.style.height = "auto";
              inputRef.current.style.height = `${Math.min(
                inputRef.current.scrollHeight,
                104
              )}px`;
            }
          });
        }
      } else {
        focusAndResizeInput();
      }
    });

    const unsubFocus = window.electron.onFocusInput(() => {
      focusAndResizeInput();
    });

    return () => {
      unsubDock?.();
      unsubFocus?.();
      unsubUpdate?.();
    };
  }, [
    clearHideTimer,
    collapseOnBlur,
    focusAndResizeInput,
    submitTranslation,
    syncMousePassThrough
  ]);

  // --- Persist Everything Locally (Disk JSON in Electron + localStorage fallback) ---
  useEffect(() => {
    const cleanMessages = messages
      .filter((m) => m.status !== "translating")
      .slice(-50);
    const cleanHistory = history.slice(0, 500);

    try {
      localStorage.setItem("sourceLang", sourceLang);
      localStorage.setItem("targetLang", targetLang);
      localStorage.setItem("provider", provider);
      localStorage.setItem("geminiKey", geminiKey);
      localStorage.setItem("appsScriptUrl", appsScriptUrl);
      localStorage.setItem("translay_globalShortcut", globalShortcut);
      localStorage.setItem("translay_autoCapture", String(autoCaptureClipboard));
      localStorage.setItem(
        "translay_autoTranslateClipboard",
        String(autoTranslateClipboard)
      );
      localStorage.setItem("translay_collapseOnBlur", String(collapseOnBlur));
      localStorage.setItem("translay_messages", JSON.stringify(cleanMessages));
      localStorage.setItem("translay_history", JSON.stringify(cleanHistory));
    } catch {
      // Ignore storage quota errors
    }

    if (
      hasHydratedLocalRef.current &&
      window.electron &&
      typeof window.electron.saveLocalData === "function"
    ) {
      window.electron.saveLocalData({
        version: 1,
        updatedAt: new Date().toISOString(),
        settings: {
          sourceLang,
          targetLang,
          provider,
          geminiKey,
          appsScriptUrl,
          globalShortcut,
          dockSide,
          autoCaptureClipboard,
          autoTranslateClipboard,
          collapseOnBlur
        },
        messages: cleanMessages,
        history: cleanHistory
      });
    }
  }, [
    sourceLang,
    targetLang,
    provider,
    geminiKey,
    appsScriptUrl,
    globalShortcut,
    dockSide,
    autoCaptureClipboard,
    autoTranslateClipboard,
    collapseOnBlur,
    messages,
    history
  ]);

  useEffect(() => {
    if (isExpanded && feedEndRef.current) {
      feedEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isExpanded]);

  // --- Modifier Key Tracking (for shortcut recording) ---
  useEffect(() => {
    const updateModifier = (e, isDown) => {
      if (Object.prototype.hasOwnProperty.call(heldModifiersRef.current, e.code)) {
        heldModifiersRef.current[e.code] = isDown;
      }
    };
    const onDown = (e) => updateModifier(e, true);
    const onUp = (e) => updateModifier(e, false);
    const onBlur = () => {
      Object.keys(heldModifiersRef.current).forEach((k) => {
        heldModifiersRef.current[k] = false;
      });
    };
    window.addEventListener("keydown", onDown, true);
    window.addEventListener("keyup", onUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown, true);
      window.removeEventListener("keyup", onUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // --- Mascot Tab Vertical Reposition Dragging ---
  useEffect(() => {
    const handlePointerMove = (e) => {
      if (!tabDragRef.current.active) return;
      const deltaY = e.screenY - tabDragRef.current.startY;

      if (!tabDragRef.current.movedY && Math.abs(deltaY) > 5) {
        tabDragRef.current.movedY = true;
        setIsDraggingTab(true);
      }

      if (tabDragRef.current.movedY && window.electron) {
        window.electron.pillDragMove(deltaY);
      }
    };

    const handlePointerUp = () => {
      if (!tabDragRef.current.active) return;
      const wasMoved = tabDragRef.current.movedY;
      tabDragRef.current.active = false;
      tabDragRef.current.movedY = false;
      setIsDraggingTab(false);

      if (window.electron) {
        window.electron.pillDragEnd();
      }
      if (!wasMoved) {
        toggleSidebar();
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [toggleSidebar]);

  const handleTabPointerDown = (e) => {
    if (e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest("[data-no-drag='true']")) {
      return;
    }
    clearHideTimer();
    syncMousePassThrough(false);
    tabDragRef.current = {
      active: true,
      startY: e.screenY,
      movedY: false
    };
    if (window.electron) {
      window.electron.pillDragStart();
    }
  };

  // --- Close dropdowns on outside click ---
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- Open / Close Settings ---
  const openSettingsModal = useCallback(() => {
    setTempProvider(provider);
    setTempGeminiKey(geminiKey);
    setTempAppsScriptUrl(appsScriptUrl);
    setTempDockSide(dockSide);
    setTempGlobalShortcut(globalShortcut);
    setTempAutoCapture(autoCaptureClipboard);
    setTempAutoTranslate(autoTranslateClipboard);
    setTempCollapseOnBlur(collapseOnBlur);
    setTempOpenAtStartup(openAtStartup);
    setRecordingShortcut(false);
    setRecordingText("");
    setSettingsTab("general");
    setIsSettingsOpen(true);
    if (window.electron) {
      window.electron.setCollapseOnBlur(false);
    }
  }, [
    provider,
    geminiKey,
    appsScriptUrl,
    dockSide,
    globalShortcut,
    autoCaptureClipboard,
    autoTranslateClipboard,
    collapseOnBlur,
    openAtStartup
  ]);

  const closeSettingsModal = useCallback(() => {
    setRecordingShortcut(false);
    setRecordingText("");
    setIsSettingsOpen(false);
    if (window.electron) {
      window.electron.setCollapseOnBlur(collapseOnBlur);
    }
  }, [collapseOnBlur]);

  const saveSettings = async (e) => {
    e.preventDefault();

    setProvider(tempProvider);
    setGeminiKey(tempGeminiKey);
    setAppsScriptUrl(tempAppsScriptUrl);
    setDockSide(tempDockSide);
    setGlobalShortcut(tempGlobalShortcut);
    setAutoCaptureClipboard(tempAutoCapture);
    setAutoTranslateClipboard(tempAutoTranslate);
    setCollapseOnBlur(tempCollapseOnBlur);
    setOpenAtStartup(tempOpenAtStartup);

    localStorage.setItem("provider", tempProvider);
    localStorage.setItem("geminiKey", tempGeminiKey);
    localStorage.setItem("appsScriptUrl", tempAppsScriptUrl);
    localStorage.setItem("translay_globalShortcut", tempGlobalShortcut);
    localStorage.setItem("translay_autoCapture", String(tempAutoCapture));
    localStorage.setItem(
      "translay_autoTranslateClipboard",
      String(tempAutoTranslate)
    );
    localStorage.setItem("translay_collapseOnBlur", String(tempCollapseOnBlur));

    if (window.electron) {
      await window.electron.setDockSide(tempDockSide);
      await window.electron.setCollapseOnBlur(tempCollapseOnBlur);
      await window.electron.toggleStartup(tempOpenAtStartup);
      const ok = await window.electron.setGlobalShortcut(tempGlobalShortcut);
      showToast(ok ? "Settings saved" : "Settings saved (hotkey unavailable)");
    } else {
      showToast("Settings saved");
    }

    setIsSettingsOpen(false);
  };

  // --- Actions ---
  const handleSend = () => {
    if (!inputText.trim()) return;
    const textToSend = inputText;
    setInputText("");
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }
    submitTranslation(textToSend);
  };

  const handleInputKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInputChange = (e) => {
    setInputText(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 104)}px`;
  };

  const swapLanguages = useCallback(() => {
    if (sourceLang === "auto") {
      const lastDone = [...messages]
        .reverse()
        .find((m) => m.detectedLang && m.detectedLang !== "auto");
      const fallback =
        lastDone?.detectedLang && lastDone.detectedLang !== targetLang
          ? lastDone.detectedLang
          : targetLang === "ar"
            ? "en"
            : "ar";
      setSourceLang(targetLang);
      setTargetLang(fallback);
    } else {
      setSourceLang(targetLang);
      setTargetLang(sourceLang);
    }
  }, [messages, sourceLang, targetLang]);

  const clearChat = useCallback(() => {
    setMessages([]);
    localStorage.removeItem("translay_messages");
    showToast("Chat cleared");
    focusAndResizeInput();
  }, [focusAndResizeInput, showToast]);

  const openHistoryModal = useCallback(() => {
    setHistoryQuery("");
    setIsSettingsOpen(false);
    setIsMenuOpen(false);
    setIsHistoryOpen(true);
    requestAnimationFrame(() => {
      historySearchRef.current?.focus();
    });
  }, []);

  const deleteHistoryItem = useCallback((id) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAllHistory = useCallback(() => {
    setHistory([]);
    localStorage.removeItem("translay_history");
    showToast("History cleared");
  }, [showToast]);

  const reuseHistoryItem = useCallback(
    (item) => {
      if (!item) return;
      if (item.sourceLang) setSourceLang(item.sourceLang);
      if (item.targetLang) setTargetLang(item.targetLang);
      setMessages((prev) => [
        ...prev.slice(-49),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sourceText: item.sourceText,
          translatedText: item.translatedText,
          sourceLang: item.sourceLang || "auto",
          detectedLang: item.detectedLang || item.sourceLang || "auto",
          targetLang: item.targetLang || "ar",
          status: "done",
          error: ""
        }
      ]);
      setIsHistoryOpen(false);
      focusAndResizeInput();
    },
    [focusAndResizeInput]
  );

  const copyMessage = useCallback(
    (msg) => {
      if (!msg?.translatedText) return;
      navigator.clipboard
        .writeText(msg.translatedText)
        .then(() => {
          setCopiedId(msg.id);
          setTimeout(() => {
            setCopiedId((prev) => (prev === msg.id ? null : prev));
          }, 1600);
        })
        .catch(() => {
          showToast("Failed to copy");
        });
    },
    [showToast]
  );

  const speakText = useCallback(
    (text, langCode) => {
      if (!window.speechSynthesis || !text) {
        showToast("Speech synthesis unavailable");
        return;
      }
      window.speechSynthesis.cancel();
      if (langCode === "auto") {
        detectLanguage(text)
          .then((detected) => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = detected || "en";
            window.speechSynthesis.speak(u);
          })
          .catch(() => {
            const u = new SpeechSynthesisUtterance(text);
            window.speechSynthesis.speak(u);
          });
      } else {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = langCode;
        window.speechSynthesis.speak(u);
      }
    },
    [showToast]
  );

  // --- Keyboard Shortcuts inside App ---
  useEffect(() => {
    const onKeyDown = (e) => {
      if (recordingShortcut) return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (isQuitConfirmOpen) {
          setIsQuitConfirmOpen(false);
          return;
        }
        if (isHistoryOpen) {
          setIsHistoryOpen(false);
          return;
        }
        if (isSettingsOpen) {
          closeSettingsModal();
          return;
        }
        if (isMenuOpen) {
          setIsMenuOpen(false);
          return;
        }
        if (activeDropdown) {
          setActiveDropdown(null);
          return;
        }
        if (isExpanded) {
          collapseSidebar();
        }
        return;
      }

      if (e.altKey && e.code === "Space") {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === "KeyH") {
        e.preventDefault();
        if (isExpanded) {
          if (isHistoryOpen) setIsHistoryOpen(false);
          else openHistoryModal();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
        e.preventDefault();
        if (!isSettingsOpen && !isHistoryOpen && isExpanded) {
          setIsMenuOpen((prev) => !prev);
          setMenuQuery("");
          setMenuSelectedIndex(0);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        if (isExpanded) {
          if (isSettingsOpen) closeSettingsModal();
          else openSettingsModal();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeDropdown,
    closeSettingsModal,
    collapseSidebar,
    isExpanded,
    isHistoryOpen,
    isMenuOpen,
    isQuitConfirmOpen,
    isSettingsOpen,
    openHistoryModal,
    openSettingsModal,
    recordingShortcut,
    toggleSidebar
  ]);

  useEffect(() => {
    if (isMenuOpen && menuSearchRef.current) {
      menuSearchRef.current.focus();
    }
  }, [isMenuOpen]);

  // --- Shortcut Recorder ---
  const handleRecordKeyDown = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const isMod = [
      "ControlLeft",
      "ControlRight",
      "ShiftLeft",
      "ShiftRight",
      "AltLeft",
      "AltRight",
      "MetaLeft",
      "MetaRight"
    ].includes(e.code);

    const mods = [];
    if (heldModifiersRef.current.ControlLeft || e.code === "ControlLeft") mods.push("ControlLeft");
    if (heldModifiersRef.current.ControlRight || e.code === "ControlRight") mods.push("ControlRight");
    if (heldModifiersRef.current.ShiftLeft || e.code === "ShiftLeft") mods.push("ShiftLeft");
    if (heldModifiersRef.current.ShiftRight || e.code === "ShiftRight") mods.push("ShiftRight");
    if (heldModifiersRef.current.AltLeft || e.code === "AltLeft") mods.push("AltLeft");
    if (heldModifiersRef.current.AltRight || e.code === "AltRight") mods.push("AltRight");
    if (heldModifiersRef.current.MetaLeft || e.code === "MetaLeft") mods.push("MetaLeft");
    if (heldModifiersRef.current.MetaRight || e.code === "MetaRight") mods.push("MetaRight");

    if (isMod) {
      setRecordingText(
        mods.length > 0
          ? `${mods.map((m) => formatShortcutDisplay(m)).join(" + ")} + ...`
          : "Press shortcut..."
      );
      return;
    }

    if (mods.length === 0) {
      setRecordingText("Include Ctrl, Alt, Shift, or Win");
      return;
    }

    setTempGlobalShortcut([...mods, e.code].join("+"));
    setRecordingShortcut(false);
    setRecordingText("");
  };

  // --- Command Menu Items ---
  const lastCompletedMsg = [...messages]
    .reverse()
    .find((m) => m.status === "done" && m.translatedText);

  const menuItems = [
    {
      id: "history",
      title: "Translation History",
      icon: History,
      shortcut: [
        <span key="ch" className="key-cap">
          Ctrl
        </span>,
        <span key="kh" className="key-cap">
          H
        </span>
      ],
      action: () => {
        setIsMenuOpen(false);
        openHistoryModal();
      }
    },
    {
      id: "swap",
      title: "Swap Languages",
      icon: ArrowLeftRight,
      action: () => {
        swapLanguages();
        setIsMenuOpen(false);
      }
    },
    {
      id: "copy-last",
      title: "Copy Latest Translation",
      icon: Copy,
      action: () => {
        if (lastCompletedMsg) copyMessage(lastCompletedMsg);
        else showToast("No translation yet");
        setIsMenuOpen(false);
      }
    },
    {
      id: "clear",
      title: "Clear Chat History",
      icon: Trash2,
      action: () => {
        clearChat();
        setIsMenuOpen(false);
      }
    },
    {
      id: "dock-side",
      title: `Move Dock to ${dockSide === "right" ? "Left" : "Right"} Edge`,
      icon: Sliders,
      action: async () => {
        const nextSide = dockSide === "right" ? "left" : "right";
        setDockSide(nextSide);
        if (window.electron) await window.electron.setDockSide(nextSide);
        setIsMenuOpen(false);
      }
    },
    {
      id: "settings",
      title: "Open Settings",
      icon: Settings,
      shortcut: [
        <span key="c" className="key-cap">
          Ctrl
        </span>,
        <span key="k" className="key-cap">
          ,
        </span>
      ],
      action: () => {
        setIsMenuOpen(false);
        openSettingsModal();
      }
    },
    {
      id: "collapse",
      title: "Collapse to Mascot Tab",
      icon: X,
      shortcut: [
        <span key="esc" className="key-cap">
          Esc
        </span>
      ],
      action: () => {
        collapseSidebar();
      }
    },
    ...(isElectron
      ? [
          {
            id: "quit",
            title: "Quit TranSlay...",
            icon: LogOut,
            action: () => {
              setIsMenuOpen(false);
              setIsQuitConfirmOpen(true);
            }
          }
        ]
      : [])
  ];

  const filteredMenu = menuItems.filter((item) =>
    item.title.toLowerCase().includes(menuQuery.toLowerCase())
  );

  const handleMenuKeyDown = (e) => {
    if (filteredMenu.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setMenuSelectedIndex((prev) => (prev + 1) % filteredMenu.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setMenuSelectedIndex(
        (prev) => (prev - 1 + filteredMenu.length) % filteredMenu.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      filteredMenu[menuSelectedIndex]?.action();
    }
  };

  // --- Language Dropdown List ---
  const renderLangDropdown = (type) => {
    const selected = type === "source" ? sourceLang : targetLang;
    return (
      <div className="lang-dropdown">
        {Object.entries(LANGUAGE_MAP).map(([code, name]) => {
          if (type === "target" && code === "auto") return null;
          return (
            <button
              key={code}
              type="button"
              className={`lang-option ${selected === code ? "active" : ""}`}
              onClick={() => {
                if (type === "source") {
                  if (code === targetLang) {
                    setTargetLang(sourceLang === "auto" ? "en" : sourceLang);
                  }
                  setSourceLang(code);
                } else {
                  if (code === sourceLang) {
                    setSourceLang(targetLang);
                  }
                  setTargetLang(code);
                }
                setActiveDropdown(null);
              }}
            >
              <span>{name}</span>
              {selected === code && <Check size={13} />}
            </button>
          );
        })}
      </div>
    );
  };

  const shellClass = [
    "app-shell",
    !isElectron ? "is-browser" : "",
    dockSide === "left" ? "dock-left" : "dock-right"
  ]
    .filter(Boolean)
    .join(" ");

  const inputPlaceholder =
    sourceLang === "ar" ? "مراسلة TranSlay..." : "Translate with TranSlay...";

  const normalizedHistoryQuery = historyQuery.trim().toLowerCase();
  const filteredHistory = normalizedHistoryQuery
    ? history.filter(
        (item) =>
          item.sourceText.toLowerCase().includes(normalizedHistoryQuery) ||
          item.translatedText.toLowerCase().includes(normalizedHistoryQuery)
      )
    : history;

  return (
    <div className={shellClass}>
      <div className="dock-workspace">
        {/* Expandable Pure-Black Panel (380px x 540px) */}
        <div
          className={`sidebar-panel-slot ${isExpanded ? "expanded" : "collapsed"}`}
          data-interactive={isExpanded ? "true" : "false"}
        >
          <div className="sidebar-card">
            {/* Toast */}
            {toastMessage && (
              <div className="toast-pill">
                <Sparkles size={13} />
                <span>{toastMessage}</span>
              </div>
            )}

            {/* Compact Reference-Style Header */}
            <header className="sidebar-header">
              {/* Left: Minimal Borderless Icon Controls */}
              <div className="header-left-actions">
                <button
                  type="button"
                  className="header-icon-btn"
                  onClick={collapseSidebar}
                  title="Collapse to edge tab (Esc)"
                  aria-label="Collapse to edge tab"
                >
                  <X size={15} />
                </button>

                <button
                  type="button"
                  className={`header-icon-btn ${isHistoryOpen ? "active" : ""}`}
                  onClick={() =>
                    isHistoryOpen ? setIsHistoryOpen(false) : openHistoryModal()
                  }
                  title="Translation History (Ctrl+H)"
                  aria-label="Translation History"
                >
                  <History size={14} />
                </button>

                <button
                  type="button"
                  className="header-icon-btn"
                  onClick={clearChat}
                  disabled={messages.length === 0}
                  title="Clear current chat"
                  aria-label="Clear current chat"
                >
                  <Trash2 size={14} />
                </button>

                <button
                  type="button"
                  className="header-icon-btn"
                  onClick={openSettingsModal}
                  title="Settings (Ctrl+,)"
                  aria-label="Settings"
                >
                  <Settings size={14} />
                </button>
              </div>

              {/* Right: TranSlay Title + Muted Language Subtitle + Far-Right Mascot Badge */}
              <div className="header-right-brand">
                <div className="header-brand-text">
                  <div className="header-title">TranSlay</div>

                  <div className="header-lang-subtitle" ref={dropdownRef}>
                    <div className="lang-select-wrap">
                      <button
                        type="button"
                        className="lang-trigger-muted"
                        onClick={() =>
                          setActiveDropdown(
                            activeDropdown === "source" ? null : "source"
                          )
                        }
                        title={`Source: ${LANGUAGE_MAP[sourceLang] || sourceLang}`}
                      >
                        <span>
                          {SHORT_LANG_LABELS[sourceLang] ||
                            LANGUAGE_MAP[sourceLang] ||
                            sourceLang}
                        </span>
                        <ChevronDown size={11} />
                      </button>
                      {activeDropdown === "source" && renderLangDropdown("source")}
                    </div>

                    <button
                      type="button"
                      className="lang-swap-muted"
                      onClick={swapLanguages}
                      title="Swap languages"
                      aria-label="Swap languages"
                    >
                      <ArrowLeftRight size={11} />
                    </button>

                    <div className="lang-select-wrap">
                      <button
                        type="button"
                        className="lang-trigger-muted"
                        onClick={() =>
                          setActiveDropdown(
                            activeDropdown === "target" ? null : "target"
                          )
                        }
                        title={`Target: ${LANGUAGE_MAP[targetLang] || targetLang}`}
                      >
                        <span>
                          {SHORT_LANG_LABELS[targetLang] ||
                            LANGUAGE_MAP[targetLang] ||
                            targetLang}
                        </span>
                        <ChevronDown size={11} />
                      </button>
                      {activeDropdown === "target" && renderLangDropdown("target")}
                    </div>
                  </div>
                </div>

                <div className="header-mascot-badge" title="TranSlay">
                  <img
                    src={BOT_IMAGE_SRC}
                    alt="TranSlay Mascot"
                    className="header-mascot-img"
                    draggable={false}
                  />
                </div>
              </div>
            </header>

            {/* Differential Delta Update Status Banner */}
            {(updateState.status === "available" ||
              updateState.status === "downloading" ||
              updateState.status === "downloaded") && (
              <div className="update-banner">
                <span>
                  {updateState.status === "available" &&
                    `Update v${updateState.version} found, downloading...`}
                  {updateState.status === "downloading" &&
                    `Downloading update (${updateState.percent || 0}%)...`}
                  {updateState.status === "downloaded" &&
                    `TranSlay v${updateState.version} ready to install`}
                </span>
                {updateState.status === "downloaded" && (
                  <button
                    type="button"
                    className="update-banner-action"
                    onClick={() => window.electron?.installUpdate?.()}
                  >
                    Restart & Update
                  </button>
                )}
              </div>
            )}

            {/* Scrollable Translation Feed */}
            <main className="chat-feed">
              {messages.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon-wrap">
                    <img
                      src={BOT_IMAGE_SRC}
                      alt="TranSlay Mascot"
                      className="empty-bot-img"
                      draggable={false}
                    />
                  </div>
                  <div className="empty-title">TranSlay</div>
                  <p className="empty-subtitle" dir="auto">
                    Instant floating translation across English, Arabic, and 15+
                    languages — zero cost.
                  </p>
                  <div className="empty-hints">
                    <span className="hint-chip">Enter to translate</span>
                    <span className="hint-chip">Shift+Enter newline</span>
                    <span className="hint-chip">
                      {formatShortcutDisplay(globalShortcut)}
                    </span>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const displaySrc =
                    msg.detectedLang && msg.detectedLang !== "auto"
                      ? msg.detectedLang
                      : msg.sourceLang;
                  return (
                    <div key={msg.id} className="chat-turn">
                      <div className="user-bubble-wrap">
                        <div className="user-bubble" dir="auto">
                          {msg.sourceText}
                        </div>
                      </div>

                      <div className="assistant-output">
                        {msg.status === "translating" ? (
                          <div className="translating-row">
                            <div className="pulse-dots">
                              <span />
                              <span />
                              <span />
                            </div>
                            <span>Translating...</span>
                          </div>
                        ) : msg.status === "error" ? (
                          <div className="error-box">
                            <span>{msg.error}</span>
                            <button
                              type="button"
                              className="retry-btn"
                              onClick={() =>
                                submitTranslation(
                                  msg.sourceText,
                                  msg.sourceLang,
                                  msg.targetLang
                                )
                              }
                            >
                              Retry
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="translated-text" dir="auto">
                              {msg.translatedText}
                            </div>
                            <div className="output-actions">
                              <div className="output-action-buttons">
                                <button
                                  type="button"
                                  className={`msg-action-btn ${
                                    copiedId === msg.id ? "copied" : ""
                                  }`}
                                  onClick={() => copyMessage(msg)}
                                  title="Copy translation"
                                >
                                  {copiedId === msg.id ? (
                                    <>
                                      <Check size={13} />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={13} />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="msg-action-btn"
                                  onClick={() =>
                                    speakText(msg.translatedText, msg.targetLang)
                                  }
                                  title="Listen to translation"
                                >
                                  <Volume2 size={13} />
                                  <span>Listen</span>
                                </button>
                              </div>
                              <span className="msg-meta">
                                {displaySrc} → {msg.targetLang}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={feedEndRef} />
            </main>

            {/* Bottom Full-Width Dark Pill Input */}
            <footer className="input-bar-container">
              <div className="input-pill">
                <textarea
                  ref={inputRef}
                  rows={1}
                  dir="auto"
                  className="chat-input"
                  placeholder={inputPlaceholder}
                  value={inputText}
                  onChange={handleInputChange}
                  onKeyDown={handleInputKeyDown}
                />
                <button
                  type="button"
                  className={`send-btn ${inputText.trim() ? "active" : ""}`}
                  onClick={handleSend}
                  disabled={!inputText.trim()}
                  title="Translate (Enter)"
                  aria-label="Translate"
                >
                  <ArrowUp size={15} />
                </button>
              </div>
            </footer>

            {/* Translation History Drawer */}
            {isHistoryOpen && (
              <div
                className="modal-overlay"
                onClick={() => setIsHistoryOpen(false)}
              >
                <div
                  className="modal-card history-card"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <h3>Translation History ({history.length})</h3>
                    <div className="history-header-actions">
                      <button
                        type="button"
                        className="history-clear-btn"
                        onClick={clearAllHistory}
                        disabled={history.length === 0}
                        title="Clear all saved history"
                      >
                        Clear All
                      </button>
                      <button
                        type="button"
                        className="header-icon-btn"
                        onClick={() => setIsHistoryOpen(false)}
                        aria-label="Close history"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="history-search-wrap">
                    <Search size={14} />
                    <input
                      ref={historySearchRef}
                      dir="auto"
                      placeholder="Search saved translations..."
                      value={historyQuery}
                      onChange={(e) => setHistoryQuery(e.target.value)}
                    />
                  </div>

                  <div className="history-list">
                    {filteredHistory.length === 0 ? (
                      <div className="history-empty">
                        {history.length === 0
                          ? "No translations saved yet. Every translation is saved locally on your device."
                          : `No history entries match "${historyQuery}".`}
                      </div>
                    ) : (
                      filteredHistory.map((item) => {
                        const srcCode =
                          item.detectedLang && item.detectedLang !== "auto"
                            ? item.detectedLang
                            : item.sourceLang;
                        return (
                          <div key={item.id} className="history-item">
                            <div className="history-item-top">
                              <span className="history-lang-tag">
                                {srcCode} → {item.targetLang}
                              </span>
                              <span className="history-time">
                                {formatHistoryTime(item.createdAt)}
                              </span>
                            </div>

                            <div className="history-item-source" dir="auto">
                              {item.sourceText}
                            </div>

                            <div className="history-item-target" dir="auto">
                              {item.translatedText}
                            </div>

                            <div className="history-item-actions">
                              <div className="output-action-buttons">
                                <button
                                  type="button"
                                  className={`msg-action-btn ${
                                    copiedId === item.id ? "copied" : ""
                                  }`}
                                  onClick={() => copyMessage(item)}
                                  title="Copy translation"
                                >
                                  {copiedId === item.id ? (
                                    <>
                                      <Check size={12} />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={12} />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="msg-action-btn"
                                  onClick={() =>
                                    speakText(item.translatedText, item.targetLang)
                                  }
                                  title="Listen"
                                >
                                  <Volume2 size={12} />
                                  <span>Listen</span>
                                </button>
                                <button
                                  type="button"
                                  className="msg-action-btn"
                                  onClick={() => reuseHistoryItem(item)}
                                  title="Load into chat"
                                >
                                  <CornerUpLeft size={12} />
                                  <span>Open</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                className="msg-action-btn"
                                onClick={() => deleteHistoryItem(item.id)}
                                title="Delete entry"
                                aria-label="Delete history entry"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="history-storage-note">
                    <span>Saved locally</span>
                    <span
                      className="history-storage-path"
                      title={localDataPath || "Browser localStorage"}
                    >
                      {localDataPath || "Local browser storage"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Settings Modal */}
            {isSettingsOpen && (
              <div className="modal-overlay" onClick={closeSettingsModal}>
                <form
                  className="modal-card"
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={saveSettings}
                >
                  <div className="modal-header">
                    <h3>TranSlay Settings</h3>
                    <button
                      type="button"
                      className="header-icon-btn"
                      onClick={closeSettingsModal}
                      aria-label="Close settings"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="settings-tabs">
                    <button
                      type="button"
                      className={`tab-btn ${
                        settingsTab === "general" ? "active" : ""
                      }`}
                      onClick={() => setSettingsTab("general")}
                    >
                      <Sliders size={13} />
                      <span>General</span>
                    </button>
                    <button
                      type="button"
                      className={`tab-btn ${
                        settingsTab === "shortcuts" ? "active" : ""
                      }`}
                      onClick={() => setSettingsTab("shortcuts")}
                    >
                      <Keyboard size={13} />
                      <span>Hotkeys</span>
                    </button>
                  </div>

                  <div className="modal-body">
                    {settingsTab === "general" ? (
                      <>
                        <div className="field-group">
                          <label>Translation Engine (Free)</label>
                          <select
                            className="field-input"
                            value={tempProvider}
                            onChange={(e) => setTempProvider(e.target.value)}
                          >
                            <option value="google">
                              Google Translate (Free Keyless)
                            </option>
                            <option value="appsScript">
                              Google Apps Script (Custom URL)
                            </option>
                            <option value="gemini">
                              Gemini API (Free Tier Key)
                            </option>
                          </select>
                        </div>

                        {tempProvider === "appsScript" && (
                          <div className="field-group">
                            <label>Google Apps Script URL</label>
                            <input
                              type="url"
                              className="field-input"
                              placeholder="https://script.google.com/macros/s/.../exec"
                              value={tempAppsScriptUrl}
                              onChange={(e) =>
                                setTempAppsScriptUrl(e.target.value)
                              }
                              required
                            />
                          </div>
                        )}

                        {tempProvider === "gemini" && (
                          <div className="field-group">
                            <label>Gemini API Key</label>
                            <input
                              type="password"
                              className="field-input"
                              placeholder="AIzaSy..."
                              value={tempGeminiKey}
                              onChange={(e) => setTempGeminiKey(e.target.value)}
                              required
                            />
                          </div>
                        )}

                        <div className="field-row">
                          <div className="field-group">
                            <label>Dock Edge</label>
                            <select
                              className="field-input"
                              value={tempDockSide}
                              onChange={(e) => setTempDockSide(e.target.value)}
                            >
                              <option value="right">Right Edge</option>
                              <option value="left">Left Edge</option>
                            </select>
                          </div>
                          <div className="field-group">
                            <label>Target Language</label>
                            <select
                              className="field-input"
                              value={targetLang}
                              onChange={(e) => setTargetLang(e.target.value)}
                            >
                              {Object.entries(LANGUAGE_MAP).map(([code, name]) =>
                                code === "auto" ? null : (
                                  <option key={code} value={code}>
                                    {name}
                                  </option>
                                )
                              )}
                            </select>
                          </div>
                        </div>

                        <label className="checkbox-row">
                          <input
                            type="checkbox"
                            checked={tempAutoCapture}
                            onChange={(e) => setTempAutoCapture(e.target.checked)}
                          />
                          <span>Pre-fill clipboard text on global hotkey</span>
                        </label>

                        <label className="checkbox-row">
                          <input
                            type="checkbox"
                            checked={tempAutoTranslate}
                            disabled={!tempAutoCapture}
                            onChange={(e) =>
                              setTempAutoTranslate(e.target.checked)
                            }
                          />
                          <span>Auto-translate captured clipboard text</span>
                        </label>

                        {isElectron && (
                          <>
                            <label className="checkbox-row">
                              <input
                                type="checkbox"
                                checked={tempCollapseOnBlur}
                                onChange={(e) =>
                                  setTempCollapseOnBlur(e.target.checked)
                                }
                              />
                              <span>Collapse to edge tab when clicking outside</span>
                            </label>

                            <label className="checkbox-row">
                              <input
                                type="checkbox"
                                checked={tempOpenAtStartup}
                                onChange={(e) =>
                                  setTempOpenAtStartup(e.target.checked)
                                }
                              />
                              <span>Launch TranSlay on system startup</span>
                            </label>

                            <div className="settings-section-card">
                              <div className="settings-section-meta">
                                <span className="settings-section-title">
                                  TranSlay v{appVersion}
                                </span>
                                <span className="settings-section-sub">
                                  {updateState.status === "checking" &&
                                    "Checking for updates..."}
                                  {updateState.status === "up-to-date" &&
                                    "You are on the latest version"}
                                  {updateState.status === "downloading" &&
                                    `Downloading delta update (${updateState.percent || 0}%)...`}
                                  {updateState.status === "downloaded" &&
                                    `v${updateState.version} ready to install`}
                                  {updateState.status === "dev-mode" &&
                                    "Auto-update runs in packaged releases"}
                                  {updateState.status === "error" &&
                                    (updateState.message || "Update check failed")}
                                  {(updateState.status === "idle" ||
                                    updateState.status === "available") &&
                                    "Automatic delta updates enabled"}
                                </span>
                              </div>
                              {updateState.status === "downloaded" ? (
                                <button
                                  type="button"
                                  className="btn-solid"
                                  onClick={() => window.electron?.installUpdate?.()}
                                >
                                  Restart
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-ghost"
                                  disabled={updateState.status === "checking"}
                                  onClick={() => window.electron?.checkForUpdates?.()}
                                >
                                  Check
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="field-group">
                          <label>Global Expand / Collapse Hotkey</label>
                          <input
                            type="text"
                            readOnly
                            className="field-input shortcut-input"
                            value={
                              recordingShortcut
                                ? recordingText
                                : formatShortcutDisplay(tempGlobalShortcut)
                            }
                            onFocus={() => {
                              setRecordingShortcut(true);
                              setRecordingText("Press keys...");
                            }}
                            onBlur={() => {
                              setRecordingShortcut(false);
                              setRecordingText("");
                            }}
                            onKeyDown={handleRecordKeyDown}
                          />
                        </div>

                        <div className="field-row">
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => setTempGlobalShortcut("Alt+Space")}
                          >
                            Use Alt + Space
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() =>
                              setTempGlobalShortcut("Control+Shift+Space")
                            }
                          >
                            Use Ctrl + Shift + Space
                          </button>
                        </div>

                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                            lineHeight: 1.5
                          }}
                        >
                          Shortcuts: <strong>Enter</strong> translate,{" "}
                          <strong>Shift+Enter</strong> newline,{" "}
                          <strong>Esc</strong> collapse,{" "}
                          <strong>Ctrl+K</strong> actions.
                        </div>
                      </>
                    )}
                  </div>

                  <div
                    className="modal-footer"
                    style={
                      isElectron ? { justifyContent: "space-between" } : undefined
                    }
                  >
                    {isElectron && (
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => {
                          closeSettingsModal();
                          setIsQuitConfirmOpen(true);
                        }}
                      >
                        <LogOut size={13} />
                        <span>Quit</span>
                      </button>
                    )}
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={closeSettingsModal}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="btn-solid">
                        Save
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {/* Command Palette Overlay (Ctrl+K) */}
            {isMenuOpen && (
              <div
                className="modal-overlay"
                onClick={() => setIsMenuOpen(false)}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="cmd-search">
                    <Search size={15} />
                    <input
                      ref={menuSearchRef}
                      placeholder="Type an action..."
                      value={menuQuery}
                      onChange={(e) => {
                        setMenuQuery(e.target.value);
                        setMenuSelectedIndex(0);
                      }}
                      onKeyDown={handleMenuKeyDown}
                    />
                  </div>
                  <div className="cmd-list">
                    {filteredMenu.map((item, idx) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`cmd-item ${
                            idx === menuSelectedIndex ? "active" : ""
                          }`}
                          onMouseEnter={() => setMenuSelectedIndex(idx)}
                          onClick={item.action}
                        >
                          <span className="cmd-item-left">
                            <Icon size={14} />
                            <span>{item.title}</span>
                          </span>
                          {item.shortcut && (
                            <span style={{ display: "inline-flex", gap: "4px" }}>
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {filteredMenu.length === 0 && (
                      <div
                        style={{
                          padding: "16px",
                          textAlign: "center",
                          fontSize: "0.8rem",
                          color: "var(--text-muted)"
                        }}
                      >
                        No matching actions
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Quit TranSlay Confirmation Modal */}
            {isQuitConfirmOpen && (
              <div
                className="modal-overlay"
                onClick={() => setIsQuitConfirmOpen(false)}
              >
                <div
                  className="modal-card"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <h3>Quit TranSlay?</h3>
                    <button
                      type="button"
                      className="header-icon-btn"
                      onClick={() => setIsQuitConfirmOpen(false)}
                      aria-label="Cancel quit"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="quit-modal-body">
                    Do you really want to close TranSlay? Closing from the
                    taskbar keeps TranSlay running in the background; quitting
                    stops the floating dock and global shortcut until you reopen
                    the app.
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setIsQuitConfirmOpen(false)}
                    >
                      Keep Running
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => window.electron?.confirmCloseApp?.()}
                    >
                      <LogOut size={13} />
                      <span>Quit TranSlay</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Seamless Stacked Side-Dock Tab (Auto-Hide Edge Peek + Reveal on Hover) */}
        <div
          ref={tabColumnRef}
          className={`mascot-dock-column ${
            !isExpanded ? (isRevealed ? "peek-revealed" : "peek-hidden") : ""
          }`}
          data-interactive={isExpanded || isRevealed ? "true" : "false"}
        >
          <div
            className={`mascot-tab ${isExpanded ? "connected" : ""} ${
              isDraggingTab ? "dragging" : ""
            } ${isMascotReacting ? "reacting" : ""}`}
            data-interactive="true"
            onPointerDown={handleTabPointerDown}
            onMouseEnter={() => {
              if (!isExpandedRef.current) {
                revealTab();
                syncMousePassThrough(false);
              }
            }}
            onMouseLeave={() => {
              if (!isExpandedRef.current && !tabDragRef.current.active) {
                syncMousePassThrough(true);
                scheduleHide();
              }
            }}
            title={
              isExpanded
                ? "Collapse TranSlay (drag vertically to reposition)"
                : "Click to open TranSlay (drag vertically to reposition)"
            }
          >
            {/* Slim 10px Amber Edge Handle visible in Hidden/Peek state */}
            <div className="peek-amber-sliver" aria-hidden="true" />

            {/* Top Slot: 36x36 Rounded Square Mascot Badge */}
            <div className="mascot-avatar-btn" role="button" tabIndex={0}>
              <img
                src={BOT_IMAGE_SRC}
                alt="TranSlay Robot Mascot"
                className="mascot-avatar-img"
                draggable={false}
              />
            </div>

            {/* Bottom Slot: Subtle "+" New Translation Session Button */}
            <button
              type="button"
              data-no-drag="true"
              className="tab-new-chat-btn"
              onClick={startNewSession}
              title="New translation session"
              aria-label="New translation session"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
