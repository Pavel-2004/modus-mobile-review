/**
 * Single-surface WYSIWYG notes editor: contenteditable WebView, persists as markdown.
 * HTML→markdown runs inside the WebView (real DOMParser); Hermes cannot run turndown/CJS reliably.
 * Toolbar: injectJavaScript → document.execCommand.
 */

import { marked, setOptions } from 'marked';
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { WYSIWYG_TURNDOWN_SCRIPTS } from './wysiwygTurndownScripts.generated';

setOptions({ gfm: true, breaks: true });

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDocument(innerBodyHtml: string, placeholder: string): string {
  const ph = escapeHtml(placeholder);
  const turndownInit = `
<script>
(function(){
  var td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  td.use(turndownPluginGfm.gfm);
  window.__notesHtmlToMarkdown = function(html) {
    var probe = document.createElement('div');
    probe.innerHTML = html || '';
    var text = (probe.textContent || '').split(String.fromCharCode(160)).join(' ').trim();
    if (!text) return '';
    return td.turndown(html).trim();
  };
})();
</script>`;
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
<script>${WYSIWYG_TURNDOWN_SCRIPTS}</script>
${turndownInit}
<style>
* { box-sizing: border-box; }
html,body{margin:0;padding:0;height:100%;background:#0E0E0F;color:rgba(255,255,255,0.92);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:16px;line-height:1.62;-webkit-text-size-adjust:100%;}
#editor{min-height:100%;padding:16px 18px 48px;outline:none;}
#editor:empty:before{content:attr(data-placeholder);color:rgba(255,255,255,0.38);pointer-events:none;font-style:italic;}
h1{font-size:1.55em;font-weight:700;color:#f9fafb;margin:0.25em 0 0.45em;line-height:1.22;}
h2{font-size:1.3em;font-weight:700;color:#f3f4f6;margin:0.65em 0 0.35em;line-height:1.28;}
h3{font-size:1.12em;font-weight:650;color:#e5e7eb;margin:0.5em 0 0.3em;}
p{margin:0.45em 0;}
strong,b{font-weight:700;color:#ffffff;}
em,i{font-style:italic;}
a{color:#0d9488;}
ul,ol{padding-left:1.35em;margin:0.4em 0;}
li{margin:0.22em 0;}
li.task-list-item{list-style:none;margin-left:-0.35em;}
li.task-list-item > input[type="checkbox"]{margin-left:0;margin-right:10px;}
input[type="checkbox"]{accent-color:#0d9488;margin-right:8px;vertical-align:middle;}
code{background:rgba(255,255,255,0.11);padding:2px 6px;border-radius:4px;font-size:0.9em;}
pre{background:rgba(255,255,255,0.06);padding:10px;border-radius:8px;overflow:auto;font-size:0.92em;}
blockquote{border-left:3px solid #0d9488;margin:0.55em 0;padding:0.15em 0 0.15em 12px;color:rgba(255,255,255,0.82);}
</style></head>
<body>
<div id="editor" contenteditable="true" data-placeholder="${ph}">${innerBodyHtml}</div>
<script>
(function(){
  var editor = document.getElementById('editor');
  var typingFmt = { bold: false, italic: false };
  function normalizeTaskListBullets(){
    try {
      var inputs = editor.querySelectorAll('li > input[type="checkbox"]');
      for (var i = 0; i < inputs.length; i++) {
        var li = inputs[i].parentElement;
        if (li && li.classList) li.classList.add('task-list-item');
      }
    } catch(e) {}
  }
  function post(obj){
    try {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(obj));
    } catch(e) {}
  }
  function notifyHtml(){
    var html = editor.innerHTML;
    var md = '';
    try {
      md = window.__notesHtmlToMarkdown ? window.__notesHtmlToMarkdown(html) : '';
    } catch (err) {
      post({ type: 'mdConvertError', message: String(err) });
      return;
    }
    post({ type: 'markdown', markdown: md });
  }
  function computeFormatState(){
    var bold = false, italic = false, bullet = false, ordered = false;
    var h1 = false, h2 = false, task = false;
    // Use DOM ancestry for bold/italic: queryCommandState can be "sticky" after Enter on iOS.
    var collapsed = false;
    try {
      var selC = window.getSelection();
      if (selC && selC.rangeCount) collapsed = !!selC.getRangeAt(0).collapsed;
    } catch(e) {}
    var inEditor = false;
    try {
      var sel0 = window.getSelection();
      if (sel0 && sel0.rangeCount) {
        var node0 = sel0.anchorNode;
        var probe0 = node0;
        while (probe0) {
          if (probe0 === editor) { inEditor = true; break; }
          probe0 = probe0.parentNode;
        }
        // When selecting a range, reflect actual DOM formatting at the selection.
        if (!collapsed) {
          while (node0 && node0 !== editor) {
            var nn = node0.nodeName;
            if (nn === 'STRONG' || nn === 'B') bold = true;
            if (nn === 'EM' || nn === 'I') italic = true;
            if (bold && italic) break;
            node0 = node0.parentNode;
          }
        }
      }
    } catch(e) {}
    // When selection is collapsed, execCommand('bold'/'italic') toggles "typing mode" that
    // may not reflect in DOM immediately, and queryCommandState can be sticky. Use a local
    // typingFmt that we flip on toolbar actions for instant visual feedback.
    // Collapsed selection: reflect typing mode (toolbar toggles) for immediate UX,
    // not the DOM ancestry under the caret (which can keep buttons "stuck").
    if (inEditor && collapsed) {
      bold = !!typingFmt.bold;
      italic = !!typingFmt.italic;
    }
    try { bullet = !!document.queryCommandState('insertUnorderedList'); } catch(e) {}
    try { ordered = !!document.queryCommandState('insertOrderedList'); } catch(e) {}
    try {
      var fb = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
      h1 = fb === 'h1';
      h2 = fb === 'h2';
    } catch(e) {}
    try {
      var sel = window.getSelection();
      if (sel && sel.rangeCount) {
        var n = sel.anchorNode;
        while (n && n.nodeName !== 'LI' && n !== editor) n = n.parentNode;
        if (n && n.nodeName === 'LI') {
          task = !!n.querySelector('input[type="checkbox"]');
        }
      }
    } catch(e) {}
    return { bold: bold, italic: italic, h1: h1, h2: h2, bullet: bullet, ordered: ordered, task: task };
  }
  var fmtRaf = 0;
  function notifyFormatState(){
    try {
      if (fmtRaf) cancelAnimationFrame(fmtRaf);
      fmtRaf = requestAnimationFrame(function(){
        fmtRaf = 0;
        post({ type: 'formatState', state: computeFormatState() });
      });
    } catch(e) {
      post({ type: 'formatState', state: computeFormatState() });
    }
  }
  window.__notesNotifyHtmlNow = function(){
    clearTimeout(t);
    notifyHtml();
  };
  function reportKeyboardInset(){
    var vv = window.visualViewport;
    if (!vv) {
      post({ type: 'keyboardInset', inset: 0 });
      return;
    }
    var inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    post({ type: 'keyboardInset', inset: Math.round(inset) });
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', reportKeyboardInset);
    window.visualViewport.addEventListener('scroll', reportKeyboardInset);
  }
  window.addEventListener('resize', reportKeyboardInset);
  var t;
  editor.addEventListener('input', function(){
    clearTimeout(t);
    t = setTimeout(notifyHtml, 90);
  });
  editor.addEventListener('focus', function(){
    post({ type: 'focus', focused: true });
    reportKeyboardInset();
    setTimeout(reportKeyboardInset, 80);
    setTimeout(reportKeyboardInset, 280);
    // Ensure bold/italic are not "sticky" on first focus of an empty editor.
    try {
      var txt = (editor.textContent || '').trim();
      if (!txt) {
        try { if (document.queryCommandState('bold')) document.execCommand('bold'); } catch(e) {}
        try { if (document.queryCommandState('italic')) document.execCommand('italic'); } catch(e) {}
      }
    } catch(e) {}
    // Sync typingFmt on focus based on browser typing state.
    try { typingFmt.bold = !!document.queryCommandState('bold'); } catch(e) {}
    try { typingFmt.italic = !!document.queryCommandState('italic'); } catch(e) {}
    notifyFormatState();
  });
  editor.addEventListener('blur', function(){
    window.__notesNotifyHtmlNow();
    post({ type: 'focus', focused: false });
    post({ type: 'keyboardInset', inset: 0 });
  });
  document.addEventListener('selectionchange', function(){
    // If user selects a range, align typingFmt to the DOM-derived state.
    try {
      var selS = window.getSelection();
      var isCollapsed = true;
      if (selS && selS.rangeCount) isCollapsed = !!selS.getRangeAt(0).collapsed;
      if (!isCollapsed) {
        var stS = computeFormatState();
        typingFmt.bold = !!stS.bold;
        typingFmt.italic = !!stS.italic;
      }
    } catch(e) {}
    notifyFormatState();
  });
  editor.addEventListener('keyup', notifyFormatState);
  editor.addEventListener('mouseup', notifyFormatState);
  normalizeTaskListBullets();
  setTimeout(reportKeyboardInset, 200);
  setTimeout(notifyFormatState, 180);
  window.__notesExec = function(cmd){
    editor.focus();
    try {
      if (cmd === 'h1') document.execCommand('formatBlock', false, 'h1');
      else if (cmd === 'h2') document.execCommand('formatBlock', false, 'h2');
      else if (cmd === 'bullet') document.execCommand('insertUnorderedList');
      else if (cmd === 'ordered') document.execCommand('insertOrderedList');
      else if (cmd === 'task') {
        document.execCommand('insertUnorderedList');
        var sel = window.getSelection();
        if (sel && sel.rangeCount) {
          var n = sel.anchorNode;
          while (n && n.nodeName !== 'LI') n = n.parentNode;
          if (n && n.nodeName === 'LI' && !n.querySelector('input[type=checkbox]')) {
            var cb = document.createElement('input');
            cb.type = 'checkbox';
            n.insertBefore(cb, n.firstChild);
            try { n.classList.add('task-list-item'); } catch(e) {}
            if (!n.textContent || n.textContent.trim() === '') n.appendChild(document.createTextNode(' '));
          }
        }
      }
      else if (cmd === 'bold') document.execCommand('bold');
      else if (cmd === 'italic') document.execCommand('italic');
      // execCommand already toggles bold/italic; do NOT flip typingFmt manually or the toolbar inverts.
      // Sync typingFmt from the browser after the command (collapsed caret = typing mode).
      try {
        var selX = window.getSelection();
        var collapsedX = true;
        if (selX && selX.rangeCount) collapsedX = !!selX.getRangeAt(0).collapsed;
        if (collapsedX) {
          if (cmd === 'bold') {
            try { typingFmt.bold = !!document.queryCommandState('bold'); } catch(e) {}
          }
          if (cmd === 'italic') {
            try { typingFmt.italic = !!document.queryCommandState('italic'); } catch(e) {}
          }
        }
      } catch(e) {}
      normalizeTaskListBullets();
      notifyHtml();
      notifyFormatState();
    } catch (err) {
      post({ type: 'execError', message: String(err), cmd: cmd });
    }
  };
  window.__notesBlur = function(){
    try { editor.blur(); } catch(e) {}
  };
})();
</script>
</body></html>`;
}

export interface NotesWysiwygWebEditorProps {
  /** Bump when modal opens to load fresh HTML from initialMarkdown */
  mountId: number;
  initialMarkdown: string;
  placeholder: string;
  onMarkdownChange: (markdown: string) => void;
  /** WebView editor focus — used to show the floating markdown toolbar above the keyboard */
  onFocusChange?: (focused: boolean) => void;
  /** Bottom obstruction height from WKWebView visualViewport (keyboard); complements RN Keyboard events */
  onKeyboardInsetChange?: (insetPx: number) => void;
  /** Current selection formatting state for toolbar active indicators. */
  onFormatStateChange?: (state: {
    bold: boolean;
    italic: boolean;
    h1: boolean;
    h2: boolean;
    bullet: boolean;
    ordered: boolean;
    task: boolean;
  }) => void;
}

export type NotesWysiwygWebEditorHandle = {
  exec: (cmd: 'bold' | 'italic' | 'h1' | 'h2' | 'bullet' | 'ordered' | 'task') => void;
  blur: () => void;
  /** Flush editor HTML to React Native (clears input debounce). Call before closing the modal. */
  syncMarkdownToNative: () => void;
  /** Focus the contenteditable (needed on Android after modal open; optional delay ms). */
  focusEditor: (delayMs?: number) => void;
};

export const NotesWysiwygWebEditor = forwardRef<
  NotesWysiwygWebEditorHandle,
  NotesWysiwygWebEditorProps
>(function NotesWysiwygWebEditor(
  {
    mountId,
    initialMarkdown,
    placeholder,
    onMarkdownChange,
    onFocusChange,
    onKeyboardInsetChange,
    onFormatStateChange,
  },
  ref
) {
  const webRef = useRef<WebView>(null);
  const lastMdRef = useRef<string | null>(null);

  const sourceHtml = useMemo(() => {
    const md = initialMarkdown ?? '';
    const inner = md.trim()
      ? (marked.parse(md, { async: false }) as string)
      : '';
    return buildDocument(inner, placeholder);
  }, [initialMarkdown, placeholder]);

  const emitMarkdown = useCallback(
    (md: string) => {
      if (lastMdRef.current === md) return;
      lastMdRef.current = md;
      onMarkdownChange(md);
    },
    [onMarkdownChange]
  );

  const handleMessage = useCallback(
    (event: { nativeEvent: { data: string } }) => {
      try {
        const payload = JSON.parse(event.nativeEvent.data) as {
          type?: string;
          markdown?: string;
          message?: string;
          focused?: boolean;
          inset?: number;
          state?: any;
        };
        if (payload.type === 'markdown' && typeof payload.markdown === 'string') {
          emitMarkdown(payload.markdown);
        } else if (payload.type === 'focus') {
          onFocusChange?.(!!payload.focused);
        } else if (payload.type === 'keyboardInset' && typeof payload.inset === 'number') {
          onKeyboardInsetChange?.(payload.inset);
        } else if (payload.type === 'formatState' && payload.state && typeof payload.state === 'object') {
          onFormatStateChange?.({
            bold: !!payload.state.bold,
            italic: !!payload.state.italic,
            h1: !!payload.state.h1,
            h2: !!payload.state.h2,
            bullet: !!payload.state.bullet,
            ordered: !!payload.state.ordered,
            task: !!payload.state.task,
          });
        }
      } catch {
        /* ignore */
      }
    },
    [emitMarkdown, onFocusChange, onKeyboardInsetChange, onFormatStateChange]
  );

  const runCommand = useCallback((cmd: string) => {
    const escaped = JSON.stringify(cmd);
    webRef.current?.injectJavaScript(`window.__notesExec && window.__notesExec(${escaped}); true;`);
  }, []);

  const blur = useCallback(() => {
    webRef.current?.injectJavaScript('try{window.__notesBlur&&window.__notesBlur();}catch(e){}; true;');
  }, []);

  const syncMarkdownToNative = useCallback(() => {
    webRef.current?.injectJavaScript(
      'try{window.__notesNotifyHtmlNow&&window.__notesNotifyHtmlNow();}catch(e){}; true;'
    );
  }, []);

  const focusEditor = useCallback((delayMs = 0) => {
    const delay = Math.max(0, Math.round(delayMs));
    const syncFocusToNative =
      'if(window.ReactNativeWebView){try{window.ReactNativeWebView.postMessage(JSON.stringify({type:"focus",focused:true}));}catch(e){}}';
    if (delay === 0) {
      webRef.current?.injectJavaScript(
        `(function(){function f(){try{var el=document.getElementById("editor");if(el){el.focus();${syncFocusToNative}}}catch(e){}}requestAnimationFrame(function(){requestAnimationFrame(f);});})();true;`
      );
    } else {
      webRef.current?.injectJavaScript(
        `setTimeout(function(){try{var el=document.getElementById("editor");if(el){el.focus();${syncFocusToNative}}}catch(e){}},${delay});true;`
      );
    }
  }, []);

  const handleEditorLoadEnd = useCallback(() => {
    focusEditor(0);
  }, [focusEditor]);

  useImperativeHandle(
    ref,
    () => ({
      exec: (cmd) => runCommand(cmd),
      blur,
      syncMarkdownToNative,
      focusEditor,
    }),
    [runCommand, blur, syncMarkdownToNative, focusEditor]
  );

  return (
    <View style={styles.wrap}>
      <WebView
        ref={webRef}
        key={mountId}
        originWhitelist={['*']}
        source={{ html: sourceHtml, baseUrl: '' }}
        style={styles.web}
        onMessage={handleMessage}
        onLoadEnd={handleEditorLoadEnd}
        scrollEnabled
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        showsVerticalScrollIndicator
        nestedScrollEnabled
        automaticallyAdjustContentInsets={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#0E0E0F',
  },
  web: {
    flex: 1,
    backgroundColor: '#0E0E0F',
  },
});
