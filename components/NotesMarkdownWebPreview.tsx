import { marked, setOptions } from 'marked';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

setOptions({ gfm: true, breaks: true });

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildReadOnlyDocument(innerBodyHtml: string, placeholder: string): string {
  const ph = escapeHtml(placeholder);
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
<style>
* { box-sizing: border-box; }
html,body{margin:0;padding:0;height:100%;background:transparent;color:rgba(255,255,255,0.92);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:16px;line-height:1.62;-webkit-text-size-adjust:100%;}
#viewer{min-height:100%;padding:0 5px 5px;outline:none;}
.placeholder{color:rgba(255,255,255,0.38);font-style:italic;}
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
<div id="viewer">${innerBodyHtml || `<div class="placeholder">${ph}</div>`}</div>
</body>
<script>
(function(){
  try {
    var viewer = document.getElementById('viewer');
    if (!viewer) return;
    var inputs = viewer.querySelectorAll('li > input[type="checkbox"]');
    for (var i = 0; i < inputs.length; i++) {
      var li = inputs[i].parentElement;
      if (li && li.classList) li.classList.add('task-list-item');
    }
  } catch(e) {}
})();
</script>
</body></html>`;
}

export function NotesMarkdownWebPreview({
  markdown,
  placeholder,
  onRenderedLayout,
}: {
  markdown: string;
  placeholder: string;
  onRenderedLayout?: (size: { height: number; width: number }) => void;
}) {
  const trimmed = (markdown ?? '').trim();
  const sourceHtml = useMemo(() => {
    const inner = trimmed ? (marked.parse(trimmed, { async: false }) as string) : '';
    return buildReadOnlyDocument(inner, placeholder);
  }, [trimmed, placeholder]);

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => onRenderedLayout?.(e.nativeEvent.layout)}
    >
      <WebView
        originWhitelist={['*']}
        source={{ html: sourceHtml, baseUrl: '' }}
        style={styles.web}
        scrollEnabled
        showsVerticalScrollIndicator
        nestedScrollEnabled
        automaticallyAdjustContentInsets={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: 'transparent' },
  web: { flex: 1, backgroundColor: 'transparent' },
});

