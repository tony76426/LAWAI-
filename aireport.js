/* LawAI AI Report consolidated scripts: original PDF export -> report renderer -> app order */
/* LawAI 法詢：單檔、離線可用的 A4 PDF 直接下載工具 (V2.9)。
 * 不使用第三方遠端服務，不上傳案件內容，不呼叫列印對話框。
 * 使用 Canvas 繪製中文報告後，直接組裝 JPEG 頁面 PDF。
 * PDF 採圖片式頁面：可查看、下載與列印；文字不可直接選取。
 */
(function (root) {
  'use strict';
  const W = 1240, H = 1754, PADDING = 80, BOTTOM = 107;
  const NAVY='#173959', TEXT='#26384c', MID='#55728d', PALE='#e8f1fb', LINE='#d8e3ee', GOLD='#c9a260';
  const FONT_SERIF='"Noto Serif TC","Noto Serif CJK TC","PMingLiU",serif';
  const FONT_SANS='"Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif';
  const encoder=new TextEncoder();
  const cleanse = str=>String(str||'').replace(/[\u0000-\u0008\u000b-\u001f]/g,'').trim();

  function collectParagraphs(node) {
    if (!node) return [];
    const entries=Array.from(node.querySelectorAll('p,li'));
    if (entries.length) return entries.map(x=>cleanse(x.textContent)).filter(Boolean);
    return cleanse(node.textContent).split(/\n+/).map(cleanse).filter(Boolean);
  }
  function readReport(report) {
    const out=[];
    for(const section of report.querySelectorAll('.report-section')) {
      const heading=cleanse(section.querySelector('.report-section-title')?.textContent);
      const rows=[];
      const body=section.querySelector('.report-section-body');
      if(!body)continue;
      const actionRows=Array.from(body.querySelectorAll('.report-action'));
      if(actionRows.length) {
        for(const action of actionRows) {
          const title=cleanse(action.querySelector('strong')?.textContent);
          const detail=action.querySelector('.report-action-description') || action;
          const blocks=collectParagraphs(detail);
          if (!title && !blocks.length)continue;
          rows.push({type:'number',number:cleanse(action.querySelector('.report-action-num')?.textContent),title,blocks});
        }
      } else if(body.querySelector('.report-evidence-item')) {
        const items=Array.from(body.querySelectorAll('.report-evidence-item')).map(el=>cleanse(el.querySelector('span:last-child')?.textContent)).filter(Boolean);
        items.forEach(t=>rows.push({type:'check',title:'',blocks:[t]}));
      } else {
        collectParagraphs(body).forEach(t=>rows.push({type:'plain',title:'',blocks:[t]}));
      }
      // 法條索引與必要來源警語不應在 PDF 匯出時被漏掉。
      const citations=body.querySelector('.report-law-index,.report-source-hint');
      if(citations)rows.push({type:'hint',title:'法條核對',blocks:[cleanse(citations.innerText||citations.textContent)]});
      const evidenceNote=body.querySelector('.report-evidence-note');
      if(evidenceNote) rows.push({type:'hint',title:'提醒',blocks:[cleanse(evidenceNote.textContent)]});
      out.push({heading,rows});
    }
    return {title:'線上生成式法律意見書',sub:'依據使用者提供的資訊，整理法律問題、分析方向及建議行動。',sections:out,
      disclaimer:cleanse(report.querySelector('.report-disclaimer')?.textContent)};
  }
  function makeCanvas(){const c=document.createElement('canvas');c.width=W;c.height=H;return c;}
  function rgbImagePdf(canvases) {
    // 用 Uint8Array 計算真實 byte offsets，避免中文標頭或 JPEG 位元組破壞 xref。
    const all=[], offsets=[0];let pos=0;
    function write(bytes){if(typeof bytes==='string')bytes=encoder.encode(bytes);all.push(bytes);pos+=bytes.length;}
    function obj(n,body){offsets[n]=pos;write(n+' 0 obj\n');write(body);write('\nendobj\n');}
    write('%PDF-1.4\n%\xC3\xA2\xC3\xA3\xC3\x8F\xC3\x93\n');
    const kids=canvases.map((_,i)=>String(3+i*3)+' 0 R').join(' ');
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
    obj(2,`<< /Type /Pages /Kids [${kids}] /Count ${canvases.length} >>`);
    canvases.forEach((c,i)=>{
      const p=3+i*3, content=p+1, image=p+2;
      obj(p,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);
      const commands='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n';
      obj(content,`<< /Length ${encoder.encode(commands).length} >>\nstream\n${commands}endstream`);
      const b64=c.toDataURL('image/jpeg',0.91).split(',')[1], raw=atob(b64), data=new Uint8Array(raw.length);
      for(let k=0;k<raw.length;k++)data[k]=raw.charCodeAt(k);
      offsets[image]=pos;
      write(image+' 0 obj\n');
      write(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`);
      write(data);write('\nendstream\nendobj\n');
    });
    const start=pos;
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for(let i=1;i<offsets.length;i++)write(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(all,{type:'application/pdf'});
  }
  function draw(data) {
    const canvases=[];
    let canvas,ctx,y=0,pageNumber=0;
    function startPage(){
      canvas=makeCanvas();ctx=canvas.getContext('2d',{alpha:false});
      ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
      canvases.push(canvas);pageNumber++;
      ctx.fillStyle=NAVY;ctx.fillRect(PADDING,55,6,26);
      ctx.font=`600 23px ${FONT_SANS}`;ctx.fillText('LawAI 法詢',PADDING+18,77);
      ctx.strokeStyle=LINE;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(PADDING,96);ctx.lineTo(W-PADDING,96);ctx.stroke();
      ctx.fillStyle='#8190a3';ctx.font=`21px ${FONT_SANS}`;ctx.fillText(`第 ${pageNumber} 頁`,W-PADDING-70,H-50);
      y=125;
    }
    function ensure(amount){if(y+amount>H-BOTTOM) startPage();}
    function font(size,bold=false,serif=true){ctx.font=`${bold?'700':'400'} ${size}px ${serif?FONT_SERIF:FONT_SANS}`;}
    function lineWrap(str,maxWidth,size,bold=false,serif=true){
      font(size,bold,serif);const lines=[];
      for(const part of cleanse(str).split(/\n/)){
        if(!part){lines.push('');continue;}
        let line='';
        for(const ch of Array.from(part)){
          const trial=line+ch;
          if(line && ctx.measureText(trial).width>maxWidth){lines.push(line);line=ch;}
          else line=trial;
        }
        if(line)lines.push(line);
      }
      return lines;
    }
    function paragraph(str,x,maxWidth,size=26,lineHeight=43,color=TEXT){
      const lines=lineWrap(str,maxWidth,size,false,true);
      font(size,false,true);ctx.fillStyle=color;
      for(const line of lines){ensure(lineHeight);ctx.fillText(line,x,y+size);y+=lineHeight;}
      return lines.length;
    }
    startPage();
    ensure(230);
    y+=40;ctx.fillStyle=NAVY;ctx.font=`700 50px ${FONT_SERIF}`;ctx.textAlign='center';ctx.fillText(data.title,W/2,y+48);ctx.textAlign='left';
    y+=98;ctx.fillStyle=GOLD;ctx.fillRect(W/2-120,y,240,3);y+=35;
    const subtitle=lineWrap(data.sub,W-2*PADDING,24,false,true);
    font(24,false,true);ctx.fillStyle=MID;ctx.textAlign='center';
    for(const line of subtitle){ctx.fillText(line,W/2,y+22);y+=37;}
    ctx.textAlign='left';y+=36;
    data.sections.forEach((section,idx)=>{
      ensure(155);
      ctx.fillStyle=PALE;ctx.fillRect(PADDING,y,W-2*PADDING,66);
      ctx.fillStyle=NAVY;ctx.font=`700 35px ${FONT_SERIF}`;
      ctx.fillText(section.heading||`${idx+1}、法律分析`,PADDING+21,y+46);
      y+=89;
      section.rows.forEach((row,index)=>{
        const labelSize=26, textSize=25, lineHeight=43;
        const titleX=PADDING+70, bodyX=PADDING+251;
        const titleWidth=bodyX-titleX-18;
        const blocks=(row.blocks||[]).filter(Boolean);
        // 先處理一行標題與至少一行正文；不足時另開新頁。
        ensure(96);
        const top=y;
        if(row.type==='number') {
          ctx.fillStyle='#3d729d';ctx.beginPath();ctx.arc(PADDING+24,y+24,23,0,Math.PI*2);ctx.fill();
          ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font=`700 25px ${FONT_SANS}`;ctx.fillText(row.number||String(index+1),PADDING+24,y+32);ctx.textAlign='left';
          ctx.fillStyle=NAVY;ctx.font=`700 ${labelSize}px ${FONT_SERIF}`;
          const titleLines=lineWrap(row.title,titleWidth,labelSize,true,true);
          titleLines.forEach((t,i)=>ctx.fillText(t,titleX,y+29+i*38));
        } else if(row.type==='check'){
          ctx.fillStyle='#2d759d';ctx.font=`700 28px ${FONT_SANS}`;ctx.fillText('✓',PADDING+9,y+29);
        } else if(row.type==='hint') {
          ctx.fillStyle=MID;ctx.font=`700 24px ${FONT_SANS}`;ctx.fillText(row.title,PADDING+9,y+28);
        }
        const xx=row.type==='number'?bodyX:row.type==='check'?PADDING+60:PADDING+160;
        const mw=W-PADDING-xx;
        for(let bi=0;bi<blocks.length;bi++) {
          if(bi>0)y+=5;
          const prefix=blocks[bi].startsWith('•')?'': '';
          const lines=lineWrap(prefix+blocks[bi],mw,textSize,false,true);
          font(textSize,false,true);ctx.fillStyle=TEXT;
          for(const line of lines){
            ensure(lineHeight);
            ctx.fillText(line,xx,y+28);
            y+=lineHeight;
          }
        }
        y=Math.max(y,top+55)+14;
        ensure(18);
        ctx.strokeStyle=LINE;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(PADDING,y);ctx.lineTo(W-PADDING,y);ctx.stroke();y+=15;
      });
      y+=23;
    });
    if(data.disclaimer){ensure(150);ctx.fillStyle='#eef2f6';ctx.fillRect(PADDING,y,W-PADDING*2,4);y+=22;
      const text=data.disclaimer.length>280?data.disclaimer.slice(0,280)+'…':data.disclaimer;
      paragraph(text,PADDING+6,W-PADDING*2-12,20,33,MID);
    }
    return canvases;
  }
  let busy=false;
  async function save(report) {
    if(busy)return false;
    if(!report||!report.querySelector('.law-report'))throw new Error('尚未產生完整法律意見書');
    busy=true;
    try{
      if(document.fonts?.ready)await Promise.race([document.fonts.ready,new Promise(resolve=>setTimeout(resolve,3000))]);
      const data=readReport(report);
      if(!data.sections.length)throw new Error('無法辨識法律意見書章節');
      const pages=draw(data);
      const file=rgbImagePdf(pages);
      if(file.size<1000)throw new Error('產生的 PDF 檔案大小異常');
      const url=URL.createObjectURL(file);
      const a=document.createElement('a');a.href=url;a.download='LawAI_法律意見書.pdf';a.style.display='none';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      return true;
    }finally{busy=false;}
  }
  root.LawAIStandalonePdf=Object.freeze({save,readReport,version:'2.9'});
})(window);

;
/* LawAI 法詢 — 法律意見書 V2.9 專用呈現模組。
 * 相容既有 /aireport/api/opinion 之文字回傳；不得虛構法條、判決、勝訴機率。
 * 所有 AI/使用者輸入皆經過 HTML escaping；報告僅在完成諮詢後顯示。
 */
(function (root) {
  'use strict';
  const NUMS = ['一', '二', '三', '四'];
  const TITLES = ['案件摘要', '法律分析與判斷', '建議行動方案', '蒐證與佐證資料'];
  const NO_DATA = '目前生成內容尚未提供此項具體資料，建議於正式採取法律行動前，再確認相關事實及證據。';
  const h = (str) => String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const tidy = (str) => String(str == null ? '' : str).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();
  const plain = (str) => tidy(str).replace(/^\s*#{1,5}\s*/gm, '').replace(/\*\*|__/g, '').replace(/`/g, '');
  const cap = (str, limit) => str.length <= limit ? str : str.slice(0, limit - 1) + '…';

  const ICON_PATHS = Object.freeze({
    balance: '<path d="M12 3v18M5 21h14M4 7h16M12 3 4 7M12 3l8 4M4 7l-3 6h6l-3-6ZM20 7l-3 6h6l-3-6Z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 15h8M8 18h5"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 6 10 8 10-8"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.8 9A7 7 0 0 1 18 6l2 1M4 17l2 1a7 7 0 0 0 12.2-3"/>'
  });
  function icon(name) {
    const inner = ICON_PATHS[name] || ICON_PATHS.check;
    return `<svg class="report-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  function headingInfo(line) {
    const match = plain(line).trim().match(/^([一二三四五])\s*[、.．）)]\s*(.{2,160})$/);
    if (!match) return null;
    const rest = match[2].trim();
    const colon = rest.search(/[：:]/);
    const title = (colon >= 0 ? rest.slice(0, colon) : rest).trim();
    const inline = colon >= 0 ? rest.slice(colon + 1).trim() : '';
    if (title.length >= 35) return null;
    // 同時兼容後端既有五章輸出（第三章風險評估）與新版四章輸出。
    // 依章名判定，而非按原始序號硬切：第三章風險直接排除，不顯示，也不併入其他章。
    let index = null;
    if (/風險|勝訴|勝算|機率/.test(title)) index = -1;
    else if (/案件|摘要|事實|概述/.test(title)) index = 0;
    else if (/法律|法條|分析|判斷|權利|責任/.test(title)) index = 1;
    else if (/蒐證|搜證|收證|證據|舉證|佐證|資料準備/.test(title)) index = 3;
    else if (/行動|建議|處理|對策|方案|後續措施/.test(title)) index = 2;
    return index === null ? null : {index, inline};
  }

  function parseSections(source) {
    const text = tidy(source).replace(/^```(?:text|markdown)?\s*\n/i, '').replace(/\n```\s*$/, '');
    const result = ['', '', '', ''];
    let active = null;
    const preface = [];
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      const heading = headingInfo(line);
      if (heading) {
        active = heading.index;
        if (active >= 0 && heading.inline) result[active] += heading.inline + '\n';
        continue;
      }
      if (active !== null) {
        if (active >= 0) result[active] += raw + '\n';
      } else if (line && !/^(?:【?法律意見書】?|線上生成式法律意見書|AI\s*法律意見書)$/.test(line)) {
        preface.push(raw);
      }
    }
    if (!result.some(x => x.trim())) result[1] = text;
    else if (preface.length) result[0] = preface.join('\n') + '\n' + result[0];
    return result.map(x => plain(x).trim());
  }

  function subparts(text) {
    const out = [];
    let label = '';
    let buffer = [];
    function flush() { if (buffer.join('\n').trim()) out.push({ label, text: buffer.join('\n').trim() }); buffer = []; }
    for (const line of tidy(text).split('\n')) {
      const m = line.trim().match(/^(適用法條|法律依據|法條依據|實務見解|實務理解|法院見解|初步判斷|分析結論|有利因素|不利因素|主要風險|影響評估|案件類型|主要事實|爭議焦點|待確認事項)\s*[：:]\s*(.*)$/);
      if (m) { flush(); label = m[1]; if (m[2]) buffer.push(m[2]); }
      else buffer.push(line);
    }
    flush();
    return out;
  }

  function blocks(text) {
    const src = plain(text).trim();
    if (!src) return `<p class="report-empty">${h(NO_DATA)}</p>`;
    const lines = src.split('\n').map(s => s.trim()).filter(Boolean);
    let result = '', list = [];
    function flush() { if (list.length) { result += '<ul class="report-bullets">' + list.map(s => `<li>${h(s)}</li>`).join('') + '</ul>'; list = []; } }
    for (const line of lines) {
      const listMatch = line.match(/^(?:[-•●▪]|\d+[.、)）]|[①②③④⑤⑥])\s*(.+)$/);
      if (listMatch) list.push(listMatch[1]);
      else { flush(); result += `<p>${h(line)}</p>`; }
    }
    flush();
    return result;
  }

  function row(label, content) {
    return `<div class="report-detail-row"><div class="report-row-label">${h(label)}</div><div class="report-row-content">${blocks(content)}</div></div>`;
  }

  function sectionsFromText(source) {
    let data;
    try { data = JSON.parse(source); } catch (_) {}
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const keys = [
        ['summary', 'caseSummary', 'case_summary'],
        ['legalAnalysis', 'legal_analysis', 'analysis'],
        ['actionPlan', 'action_plan', 'recommendations'],
        ['evidence', 'evidenceChecklist', 'evidence_checklist']
      ];
      const stringify = v => typeof v === 'string' ? v : Array.isArray(v) ? v.map(x => typeof x === 'string' ? '• ' + x : JSON.stringify(x)).join('\n') : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}：${String(x)}`).join('\n') : '';
      const selected = keys.map(group => stringify(group.map(k => data[k]).find(v => v != null)));
      if (selected.some(Boolean)) return selected;
    }
    return parseSections(source);
  }

  /* V2.7：將原始摘要依原有語意分組；保留來源文字，不補造案情。 */
  function splitSummary(text, context) {
    const content = plain(text || context.initialQuestion || '');
    const raw = content.split('\n').map(x => x.trim()).filter(Boolean);
    const items = [];
    const heading = /^(案件類型|案件分類|案件背景|主要事實|事實摘要|事件經過|事發經過|爭議焦點|爭議重點|目前狀況|現況|待確認事項|待釐清事項|後續疑問|核心問題)\s*[：:]\s*(.*)$/;
    const numbered = /^(?:\d{1,2}[.、)）]|[一二三四][、.．])\s*(.+)$/;
    for (const line of raw) {
      const m = line.match(heading);
      const n = line.match(numbered);
      if (m) items.push({ label: m[1], text: m[2] });
      else if (n) items.push({ label: '', text: n[1] });
      else if (items.length && line.length < 36 && !/[。！？；]$/.test(line)) items[items.length - 1].text += ' ' + line;
      else items.push({ label:'', text:line });
    }
    // 後端如僅輸出一大段，按完整句號切為最多四項；不要生造新事實。
    let guard = 0;
    while (items.length < 4 && guard++ < 8) {
      let pick = -1, max = 0, split = null;
      items.forEach((item, i) => {
        const sentences = (item.text.match(/[^。！？；]+[。！？；]?/g) || []).map(x => x.trim()).filter(Boolean);
        if (sentences.length > 1 && item.text.length > max) { pick=i; max=item.text.length; split=sentences; }
      });
      if (pick < 0) break;
      const item = items[pick];
      const cut = Math.max(1, Math.floor(split.length / 2));
      items.splice(pick,1,{label:item.label,text:split.slice(0,cut).join('')},{label:'',text:split.slice(cut).join('')});
    }
    if (items.length > 4) {
      const overflow=items.splice(3);
      items.push({label:overflow[0].label,text:overflow.map(x=>x.text).join('\n')});
    }
    const defaultTitles=['案件背景','事件經過','目前狀況','爭議重點'];
    const titleMap={
      '案件類型':'案件背景','案件分類':'案件背景','案件背景':'案件背景',
      '主要事實':'事件經過','事實摘要':'事件經過','事件經過':'事件經過','事發經過':'事件經過',
      '爭議焦點':'爭議重點','爭議重點':'爭議重點','目前狀況':'目前狀況','現況':'目前狀況',
      '待確認事項':'待釐清事項','待釐清事項':'待釐清事項','後續疑問':'後續疑問','核心問題':'核心問題'
    };
    return items.filter(x=>x.text.trim()).map((item,i)=>({title:titleMap[item.label]||defaultTitles[i]||'補充說明',text:item.text}));
  }

  function numberedRows(items, extraClass) {
    return `<div class="report-actions ${extraClass}">${items.map((item,i)=>`<div class="report-action"><span class="report-action-num" aria-hidden="true">${i+1}</span><strong>${h(item.title)}</strong><div class="report-action-description">${blocks(item.text)}</div></div>`).join('')}</div>`;
  }

  function summaryHTML(text, context) {
    const entries=splitSummary(text,context);
    return entries.length ? numberedRows(entries,'report-summary-list') : blocks(NO_DATA);
  }

  function legalHTML(text) {
    if (!text || !plain(text)) return numberedRows([
      {title:'有利論述',text:'目前尚缺可核實的法律分析內容，不能據此確認對哪一方有利。'},
      {title:'待釐清問題',text:'應進一步核對案件事實、證據及適用法規。'}
    ],'report-legal-points');
    // 新版逐爭點回答須保持問題與理由相連，避免再拆成有利及待釐清兩類。
    const issuePattern = /^爭點\s*[0-9０-９一二三四五六七八九十]+\s*[（(](.+?)[）)]\s*[：:]\s*(.*)$/;
    const issueRows = [];
    let currentIssue = null;
    for (const raw of plain(text).split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const match = line.match(issuePattern);
      if (match) {
        currentIssue = {title:match[1], text:match[2]};
        issueRows.push(currentIssue);
      } else if (currentIssue) {
        currentIssue.text += (currentIssue.text ? '\n' : '') + line;
      } else {
        issueRows.push({title:'補充分析', text:line});
      }
    }
    if (currentIssue && issueRows.some(item => item.text.trim())) {
      return numberedRows(issueRows,'report-legal-points') + lawCitations(text);
    }
    // 相容舊版後端或不符合新格式的回覆。
    const parts=subparts(text);
    const supporting=[]; const uncertain=[];
    const caution=/(尚未|尚待|待確認|待釐清|仍需|需要再|須進一步|無法確認|難以確認|不確定|資料不足|證據不足|欠缺|未檢索|未查核|尚不|無從|未進行|不提供|仍有爭議)/;
    const uncertainLabel=/(待確認|待釐清|不利|風險|影響評估|疑點|未明|不確定)/;
    const pieces=parts.length?parts:[{label:'',text:plain(text)}];
    for (const part of pieces) {
      // 逐句區分；只有原文已指出限制，才歸入「不確定」。
      const sentences=(part.text.match(/[^。！？；\n]+[。！？；]?/g)||[]).map(x=>x.trim()).filter(Boolean);
      for (const sentence of sentences) {
        if (uncertainLabel.test(part.label) || caution.test(sentence)) uncertain.push(sentence);
        else supporting.push(sentence);
      }
    }
    const list=[
      {title:'有利論述',text:supporting.join('\n') || '目前資料尚不足以確認明確有利因素，應先核對法律依據與支持主張的證據。'},
      {title:'待釐清問題',text:uncertain.join('\n') || '現有分析未明確列出待釐清事項；仍應由專業人員確認相關事實、證據及法律適用。'}
    ];
    return numberedRows(list,'report-legal-points')+lawCitations(text);
  }

  function lawCitations(text) {
    // 僅從 AI 已提到的條文抽取索引；不自行推斷條文一定適用。
    const refs = [...new Set((plain(text).match(/(?:民法|刑法|刑事訴訟法|民事訴訟法|勞動基準法|消費者保護法|公寓大廈管理條例|公司法|個人資料保護法|土地法|建築法|家事事件法)\s*第\s*[0-9０-９]+(?:\s*[-之]\s*[0-9０-９]+)?\s*條/g) || []).map(x => x.replace(/\s+/g, '')))].slice(0, 12);
    return refs.length ? `<div class="report-law-index"><span>文中提及條文（請核對現行法規）</span><div>${refs.map(x => `<span class="report-law-tag">${h(x)}</span>`).join('')}</div><a href="https://law.moj.gov.tw/" target="_blank" rel="noopener noreferrer">至全國法規資料庫查核條文 ↗</a></div>` : `<div class="report-source-hint">正式採取法律行動前，仍須核對法條現行內容及裁判來源。</div>`;
  }

  function listItems(text) {
    const src = plain(text).trim();
    if (!src) return [];
    let arr = src.split(/\n+/).map(s => s.replace(/^\s*(?:[-•●▪]|\d+[.、)）]|[①②③④⑤⑥])\s*/, '').trim()).filter(Boolean);
    if (arr.length === 1 && arr[0].length > 120) {
      arr = arr[0].split(/(?<=。)\s*/).map(x => x.trim()).filter(Boolean);
    }
    return arr.slice(0, 24);
  }

  function actionHTML(text) {
    const items = listItems(text);
    if (!items.length) return blocks('');
    const labels = ['立即措施', '整理證據', '協調處理', '法律程序'];
    return `<div class="report-actions">${items.map((item, i) => {
      const m = item.match(/^(.{2,9})[：:]\s*(.+)$/);
      const label = m ? m[1] : (labels[i] || '後續建議');
      const detail = m ? m[2] : item;
      return `<div class="report-action"><span class="report-action-num">${i+1}</span><strong>${h(label)}</strong><p>${h(detail)}</p></div>`;
    }).join('')}</div>`;
  }

  function evidenceHTML(text) {
    const items = listItems(text);
    if (!items.length) return blocks('');
    return `<div class="report-evidence-grid">${items.map(item => `<div class="report-evidence-item"><span class="report-check-icon" aria-hidden="true">${icon("check")}</span><span>${h(item)}</span></div>`).join('')}</div><p class="report-evidence-note">以上為建議核對或蒐集的資料，不代表您已持有或已完成蒐證。</p>`;
  }

  function render(source, context) {
    const sections = sectionsFromText(tidy(source));
    const body = [
      summaryHTML(sections[0], context || {}),
      legalHTML(sections[1]),
      actionHTML(sections[2]),
      evidenceHTML(sections[3])
    ];
    return `<article class="law-report" lang="zh-Hant" aria-label="AI 生成法律意見書">
      <header class="report-cover">
        <span class="report-decoration" aria-hidden="true">✦</span>
        <div class="report-cover-kicker">LawAI 法詢・法律分析報告</div>
        <div class="report-cover-title-wrap"><h2>線上生成式法律意見書</h2><span class="report-cover-balance" aria-hidden="true">${icon("balance")}</span></div>
        <div class="report-gold-rule"></div>
        <p class="report-cover-subtitle">不需要懂法律，我們會協助整理重點、評估方向，<br class="report-desktop-only">最後再判斷是否需要正式法律行動。</p>
        <div class="report-promises"><span><span class="report-promise-check" aria-hidden="true">${icon("check")}</span>不需法律背景</span><span><span class="report-promise-check" aria-hidden="true">${icon("check")}</span>清楚掌握案件重點</span><span><span class="report-promise-check" aria-hidden="true">${icon("check")}</span>提供初步建議方向</span></div>
      </header>
      ${body.map((content, i) => `<section class="opinion-section report-section report-section-${i+1}" aria-labelledby="report-title-${i+1}"><h3 id="report-title-${i+1}" class="report-section-title">${NUMS[i]}、${TITLES[i]}</h3><div class="report-section-body">${content}</div></section>`).join('')}
      <footer class="report-disclaimer"><span class="report-shield-icon" aria-hidden="true">${icon("shield")}</span><p>本報告由 AI 依使用者提供之資料自動整理，僅供初步理解法律問題，不構成律師正式法律意見；法條、裁判及具體行動仍應確認其正確性與適用性。</p></footer>
    </article>`;
  }

  root.LawAIReport = Object.freeze({ render, icon, parseSections, sectionsFromText, plainText: source => tidy(source), version: '2.9' });
})(window);

;

    
let currentStep = -1;           // -1: initial input, 1-3: followup questions
let detectedCaseType = '';
let initialQuestionText = '';

let scenarioOptions = [];
let selectedScenario = '';
let customScenario = '';

let followups = [];            // [{ q: "...", options: ["...","...","..."] }, ...]
const answersMeta = [];        // [{ selectedIndex, selectedText, customText }, ...]
// === Helpers: ensure option text length (>= 25 chars) ===
function ensureMinLen(text, minLen = 25) {
  const s = (text || "").trim();
  return s;
}
// === Subtype scoring (resolve multi-hit conflicts) ===
// If a subtype has `match` and is hit, it will be considered.
// Optional fields:
// - score: base score when matched (default 1)
// - priority: tie-breaker (default 0)
// - keywords: [RegExp,...] for extra signals (each hit +1)
function scoreSubtype(st, hay){
  try{
    if (!st || !st.match || !st.match.test(hay)) return { ok:false, score:0, priority:0 };
    let score = (typeof st.score === "number" ? st.score : 1);
    const kws = Array.isArray(st.keywords) ? st.keywords : [];
    for (const kw of kws){
      try{ if (kw && kw.test && kw.test(hay)) score += 1; } catch(e){}
    }
    const priority = (typeof st.priority === "number" ? st.priority : 0);
    return { ok:true, score, priority };
  } catch(e){
    return { ok:false, score:0, priority:0 };
  }
}
function pickBestSubtype(subtypes, hay){
  if (!Array.isArray(subtypes) || !subtypes.length) return null;
  let best = null;
  let bestMeta = null;
  for (const st of subtypes){
    const meta = scoreSubtype(st, hay);
    if (!meta.ok) continue;
    if (!bestMeta || meta.score > bestMeta.score || (meta.score === bestMeta.score && meta.priority > bestMeta.priority)){
      best = st;
      bestMeta = meta;
    }
  }
  return best;
}

function ensureOptionsMinLen(arr, minLen = 25) {
  if (!Array.isArray(arr)) return [];
  return arr.map(t => ensureMinLen(t, minLen));
}

// === 嚴格檢查情境選項字數（80～100 字） ===
function cleanPunct(text) {
  if (!text) return "";
  return String(text)
    .replace(/，。/g, "。")
    .replace(/。。+/g, "。")
    .replace(/,,+/g, "，")
    .trim();
}


function enforceOptionLengths(arr, minLen = 80, maxLen = 100) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map(raw => cleanPunct(String(raw || "").trim()))
    .filter(Boolean)
    .map(s => {
      let out = s;
      // 只做「清理／截斷」，不再自動補字
      if (out.length > maxLen) {
        out = out.slice(0, maxLen);
      }
      return cleanPunct(out);
    });
}


// === Lawyer-thinking layers (for UI color & summary) ===
// followup question index: 0=事實, 1=責任, 2=結論
function getLayerForFollowup(i){
  if (i === 0) return "fact";
  if (i === 1) return "resp";
  return "dmg";
}
function layerLabel(k){
  if (k === "fact") return "事實";
  if (k === "resp") return "責任";
  return "結論";
}

// === Case summary sentence (auto-generated) ===
function buildCaseSummary(){
  const parts = [];
  const cs = (selectedScenario || customScenario || "").trim();
  if (cs) parts.push(cs);

  // add 3 answers summary (picked first, then custom)
  for (let i = 0; i < followups.length; i++){
    const m = answersMeta[i] || {};
    const picked = (m.selectedText || "").trim();
    const custom = (m.customText || "").trim();

    const one = picked || custom;
    if (one) parts.push(one);
  }

  if (!parts.length) return "";

  // 一句話組合（避免太長：過長則截斷）
  let sentence = "本案初步情況概述為：" + parts.join("；") + "。";
  if (sentence.length > 180){
    sentence = sentence.slice(0, 176) + "…";
  }
  return cleanPunct(sentence);
}
function renderCaseSummary(){
  const panel = document.getElementById("caseSummaryPanel");
  const textEl = document.getElementById("caseSummaryText");
  // 關閉案件摘要提示面板：不再顯示，也不再帶入文字
  if (panel) panel.style.display = "none";
  if (textEl) textEl.innerText = "";
}


// persist meta for analytics
function persistMeta(){
  try{
    localStorage.setItem("lawai_answers_meta", JSON.stringify({
      ts: Date.now(),
      caseType: detectedCaseType,
      pickedTemplate: window.__pickedTemplate || "",
      legalPath: window.__legalPath || "",
      scenario: { selectedScenario, customScenario },
      answersMeta,
      followups
    }));
  }catch(e){}
}

function onCustomScenarioInput(){
  const cs = document.getElementById("customScenario");
  customScenario = (cs ? cs.value.trim() : "");
  // 若使用者開始補充，視覺上不強制清掉已選，但摘要會同步
  renderCaseSummary();
  persistMeta();
}
function onCustomAnswerInput(qIndex){
  const ta = document.getElementById("customAnswer");
  const custom = (ta ? ta.value.trim() : "");
  if (!answersMeta[qIndex]) answersMeta[qIndex] = { selectedIndex: -1, selectedText: "", customText: "", layer: getLayerForFollowup(qIndex) };
  answersMeta[qIndex].customText = custom;
  renderCaseSummary();
  persistMeta();
}

// === CaseType-based followup templates (3 questions × 3 options) ===
// 依案件類型（租賃/買賣/車禍）提供更像真人律師的追問選項。
// 若無法匹配，會退回使用 AI 生成。

// === Scenario assets (legal templates) ===
// 這裡把「情境聚焦 + 三題追問」變成可重用的法律資料資產（不依賴 AI 也能跑）。
// - base: 各案件類型的預設三題
// - subtypes: 依輸入關鍵字切換到更精準的子類模板（更像真人律師問法）

/*
============================================================
LawAI 情境式資產（Scenario Assets）擴充藍圖：33 類 → 100 類
------------------------------------------------------------
目標：
- 讓「情境聚焦 + 三題追問」在更多案件類型下可直接套用本地模板
- 每類固定 3 題追問 × 每題 3 個選項（選項至少 25 字），並支援後端統計

資產分層：
A. 核心大類（既有 33 類）
   - 買賣、租賃、車禍、借貸、詐欺、勞資、離婚、遺產…等
B. 子題延伸（新增 67 類，本版已內建，合計 100 類）
   - 租賃子題：租金爭議 / 押金返還 / 修繕責任 / 提前解約
   - 消費子題：網購糾紛 / 消費退費 / 健身房退費 / 補習班退費 / 旅遊契約
   - 不動產子題：占用排除 / 通行權 / 鄰損 / 違建 / 公寓大廈 / 管委會爭議 / 土地界址
   - 程序子題：支付命令 / 假扣押 / 假處分 / 保全證據 / 強制執行異議…等
   - 家事/繼承子題：剩餘財產分配 / 探視權 / 遺囑 / 特留分 / 遺產分割 / 遺產管理人…等
   - 刑事子題：侵占 / 竊盜 / 恐嚇（可持續擴充更多刑事類別）

維護方式：
1) 想新增第 101 類：
   - 在 LAWAI_SCENARIO_ASSETS 新增一個 key（例如 "妨害秩序"）
   - 填入 base[3]：每題 options[3]（至少 25 字；不足會自動補字）
2) 想讓模型輸入更容易命中：
   - 在 normalizeCaseTypeKey() 增加對應的關鍵字正則，回傳同名 key
============================================================
*/

// 已改為全面由 AI 動態生成情境與追問，原本的本地情境資產已移除以簡化維護。
const LAWAI_SCENARIO_ASSETS = {};




function normalizeCaseTypeKey(caseType){
  const s = String(caseType || "").trim();
  if (!s) return "";
  // 先容錯：把相近描述歸類到資產 key（可持續擴充）
  if (/(車禍|交通事故|肇事|碰撞|追撞|擦撞|行車事故)/.test(s)) return "車禍";
  if (/(租賃|租屋|房租|承租|押金|房東|租約|退租)/.test(s)) return "租賃";
  if (/(買賣|購屋|交屋|房屋買賣|中古屋|瑕疵|漏水|仲介|房屋瑕疵)/.test(s)) return "買賣";
  if (/(借貸|借款|借錢|欠款|借據|本息|還款)/.test(s)) return "借貸";
  if (/(詐欺|被騙|騙局|投資詐騙|代購詐騙|釣魚|人頭帳戶)/.test(s)) return "詐欺";
  if (/(毒品|毒|安非他命|海洛因|K他命|K他|ketamine|大麻|MDMA|搖頭丸|喵喵|咖啡包|依托咪酯|冰毒|驗尿|尿液|勒戒|戒治|戒癮|緩起訴.*治療)/i.test(s)) return "毒品";
  if (/(侵權|結論賠償|侵害權利|不當行為|車損以外結論)/.test(s)) return "侵權";
  if (/(名譽|毀謗|誹謗|公然侮辱|抹黑|爆料)/.test(s)) return "名譽毀損";
  if (/(個資|個人資料|外洩|洩漏|個資法|資料被用|盜用資料)/.test(s)) return "個資";
  if (/(勞資|勞動|欠薪|加班|資遣|解僱|離職|勞基法)/.test(s)) return "勞資";
  if (/(職災|職業災害|工傷|職務受傷|通勤職災)/.test(s)) return "職災";
  if (/(侵害配偶權|配偶權|精神賠償.*外遇|外遇.*精神賠償)/.test(s)) return "侵害配偶權";
  if (/(離婚|分居|夫妻|婚姻|外遇|婚姻破裂)/.test(s)) return "離婚";
  if (/(監護|監護權|親權|主要照顧|探視|扶養照顧)/.test(s)) return "監護權";
  if (/(扶養費|子女扶養|生活費分擔|撫養費)/.test(s)) return "扶養費";
  if (/(保護令|家暴|家庭暴力|暴力|威脅|恐嚇配偶|同居暴力)/.test(s)) return "保護令";
  if (/(遺產|繼承|遺囑|特留分|繼承人|遺產分配)/.test(s)) return "遺產";
  if (/(工程|承攬|裝修|工程款|尾款|追加款|驗收|瑕疵修補)/.test(s)) return "工程款";
  if (/(消費|退貨|退款|消保|商品瑕疵|延遲交付|履約爭議)/.test(s)) return "消費爭議";
  if (/(醫療|醫師|手術|診所|病歷|醫療疏失|併發症)/.test(s)) return "醫療糾紛";
  if (/(著作權|侵權轉載|抄襲|重製|公開傳輸|影片被用|圖片被用)/.test(s)) return "著作權";
  if (/(商標|仿冒|侵害商標|混淆|品牌被用|攀附)/.test(s)) return "商標";
  if (/(股權|股份|股東|公司法|出資|經營權|分紅|董事會)/.test(s)) return "公司股權";
  if (/(合夥|合作|分潤|退夥|結算|共同債務|夥伴)/.test(s)) return "合夥";
  if (/(票據|支票|本票|退票|跳票|背書)/.test(s)) return "票據";
  if (/(行政罰|罰鍰|裁罰|處分書|訴願|申復|行政處分)/.test(s)) return "行政罰";
  if (/(稅務|補稅|追稅|查核|稅單|營業稅|綜所稅|扣繳)/.test(s)) return "稅務";
  if (/(不動產|房地|土地|房屋|過戶|抵押|共有|占用)/.test(s)) return "不動產";
  if (/(分割共有|共有物分割|分割共有物)/.test(s)) return "分割共有物";
  if (/(借名登記|代持|人頭登記|掛名|名義人)/.test(s)) return "借名登記";
  if (/(保險|理賠|拒賠|減賠|保單|出險)/.test(s)) return "保險理賠";
  if (/(跟騷|騷擾|尾隨|糾纏|盯梢|持續聯絡)/.test(s)) return "跟騷";
  if (/(強制執行|執行|扣押|查封|支付命令|判決確定|調解筆錄)/.test(s)) return "強制執行";
  if (/(傷害|打人|互毆|毆打|驗傷|診斷證明)/.test(s)) return "刑事傷害";
  if (/(性侵|妨害性自主|猥褻|強制性交|性騷擾嚴重|不當性行為)/.test(s)) return "妨害性自主";

  
  // === 擴充：常見子題容錯（33 類 → 100 類）===
if (/(網購|電商|蝦皮|露天|momo|PChome|賣家不出貨|退貨|退款)/.test(s)) return "網購糾紛";
  if (/(退費|退款|解約退費|消費爭議|定型化契約)/.test(s)) return "消費退費";
  if (/(健身房|教練課|會籍|會員退費)/.test(s)) return "健身房退費";
  if (/(補習班|課程退費|補教|補課)/.test(s)) return "補習班退費";
  if (/(旅遊|旅行社|行程取消|退費爭議)/.test(s)) return "旅遊契約";
  if (/(醫美|美容|醫療糾紛|醫療過失|診所)/.test(s)) return "醫療過失";
  if (/(本票|裁定|本票裁定|票款)/.test(s)) return "本票裁定";
  if (/(假扣押|假處分|保全|保全程序)/.test(s)) return "保全程序";
  if (/(強制執行異議|執行異議|分配表|異議之訴)/.test(s)) return "強制執行異議";
  if (/(侵占|挪用)/.test(s)) return "侵占";
  if (/(竊盜|偷|失竊)/.test(s)) return "竊盜";
  if (/(恐嚇|勒索)/.test(s)) return "恐嚇";
  if (/(偽造|變造|偽造文書|私文書)/.test(s)) return "偽造文書";
// 若模型直接回傳已存在的 key，就原樣
  if (LAWAI_SCENARIO_ASSETS[s]) return s;
  return "";
}

const stepContainer = document.getElementById("step-container");

// 先定義語音圖示與錄音狀態，再初始化第一個輸入畫面。

// V2.5 共用語音聽寫：初始問題與三道追問皆可開始／明確按「停止」才結束。
// 瀏覽器 SpeechRecognition 不提供永久不斷的原始錄音流：若瀏覽器因停頓結束本段辨識，
// 在使用者仍希望聽寫、輸入框仍存在且服務正常時自動銜接下一段。
// 權限是否記住由瀏覽器控制；此程式不自行重複呼叫 getUserMedia 或保存錄音。
const VOICE_MIC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>';
const VOICE_STOP_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5" fill="currentColor" stroke="none"/></svg>';
function voiceButtonMarkup(buttonId, targetId) {
  return `<button type="button" id="${buttonId}" class="voice-dictation-button" onclick="toggleVoiceDictation('${targetId}')" aria-label="開始語音輸入" title="開始語音輸入" aria-pressed="false">${VOICE_MIC_SVG}</button>`;
}
function initialQuestionInputMarkup() {
  return `<div class="voice-input-with-mic initial-input-with-mic">
    <textarea id="initialQuestion" placeholder="請輸入或點選右下方麥克風說明您的問題" style="background:#ffffff;" aria-label="請描述您的法律問題"></textarea>
    ${voiceButtonMarkup('initialVoiceButton','initialQuestion')}
  </div><div id="voiceInputStatus" class="voice-input-status" role="status" aria-live="polite"></div>`;
}
var voiceSession = null;
initFirstStep();
function voiceFieldInfo(targetId){
  if (targetId === 'initialQuestion') return {buttonId:'initialVoiceButton',statusId:'voiceInputStatus'};
  if (targetId === 'customAnswer') return {buttonId:'followupVoiceButton',statusId:'followupVoiceStatus'};
  return null;
}
function setVoiceUI(session, active, message){
  if (!session) return;
  const button = document.getElementById(session.buttonId);
  const status = document.getElementById(session.statusId);
  if (button) {
    button.classList.toggle('recording', !!active);
    button.setAttribute('aria-pressed', String(!!active));
    button.setAttribute('aria-label',active ? '停止錄音' : '開始語音輸入');
    button.title=active ? '停止錄音' : '開始語音輸入';
    button.innerHTML=active ? VOICE_STOP_SVG : VOICE_MIC_SVG;
  }
  if (status && typeof message === 'string') {
    status.textContent=message;
    status.classList.toggle('listening',!!active);
  }
}
function stopVoiceDictation(clearStatus){
  const session=voiceSession;
  if (!session) return;
  session.requested=false;
  clearTimeout(session.restartTimer);
  // 先取消會話，以免舊的 onend 在新題目重新啟動錄音。
  voiceSession=null;
  setVoiceUI(session,false,clearStatus ? '' : '語音輸入已停止，您可以檢查或修改文字。');
  try { if(session.recognition) session.recognition.stop(); }catch(_){}
}
// 舊函式名稱維持可呼叫，避免其他既有按鍵流程出錯。
function stopInitialVoice(){stopVoiceDictation(true);}
function toggleInitialVoice(){toggleVoiceDictation('initialQuestion');}
function toggleVoiceDictation(targetId){
  const field=voiceFieldInfo(targetId);
  const input=document.getElementById(targetId);
  if(!field || !input) return;
  if(voiceSession){
    const wasSame=voiceSession.input === input;
    stopVoiceDictation(false);
    if(wasSame) return;
  }
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!Recognition){
    setVoiceUI({ ...field },false,'此瀏覽器不支援語音辨識，建議使用新版 Chrome 或 Edge，或直接鍵入文字。');
    return;
  }
  if(!window.isSecureContext && location.protocol!=='file:'){
    setVoiceUI({...field},false,'麥克風需要 HTTPS 安全連線或 localhost 網站環境。');
    return;
  }
  const session={targetId,input,...field,Recognition,requested:true,recognition:null,restartTimer:null,rapidRestarts:0};
  voiceSession=session;
  setVoiceUI(session,true,'正在聆聽… 需要結束時，請按右下角紅色停止鍵。');
  startVoiceSegment(session);
}
function startVoiceSegment(session){
  if(voiceSession!==session || !session.requested || document.getElementById(session.targetId)!==session.input){
    if(voiceSession===session) stopVoiceDictation(true);
    return;
  }
  const before=session.input.value.trimEnd();
  const startAt=Date.now();
  try {
    const recognition=new session.Recognition();
    session.recognition=recognition;
    recognition.lang='zh-TW';
    recognition.continuous=true;
    recognition.interimResults=true;
    recognition.maxAlternatives=1;
    recognition.onstart=()=>{
      if(voiceSession===session) setVoiceUI(session,true,'正在聆聽… 點擊紅色方塊即可停止錄音。');
    };
    recognition.onresult=(event)=>{
      if(voiceSession!==session || document.getElementById(session.targetId)!==session.input) return;
      let finalText='',interimText='';
      for(let i=0;i<event.results.length;i++){
        const result=event.results[i];
        const sentence=result[0] ? result[0].transcript : '';
        if(result.isFinal) finalText+=sentence;
        else interimText+=sentence;
      }
      const content=(finalText+interimText).trim();
      if(content){
        const nextValue=(before ? before + '\n' : '')+content;
        if(session.input.value!==nextValue){
          session.input.value=nextValue;
          session.input.dispatchEvent(new Event('input',{bubbles:true}));
        }
        session.rapidRestarts=0;
      }
    };
    recognition.onerror=(event)=>{
      if(voiceSession!==session) return;
      const code=event && event.error || '';
      // 靜音通常會導致該段 SpeechRecognition 結束；維持使用者的錄音意圖。
      if(code==='no-speech' || code==='aborted') return;
      const labels={
        'not-allowed':'麥克風未獲允許。請在網址列的網站權限中選擇「允許」，再重新啟動。',
        'service-not-allowed':'瀏覽器未開放語音辨識服務，請確認語音辨識設定。',
        'audio-capture':'無法存取麥克風，請檢查裝置或網站的麥克風設定。',
        'network':'語音辨識連線異常，請檢查網路後重試。'
      };
      session.requested=false;
      clearTimeout(session.restartTimer);
      voiceSession=null;
      setVoiceUI(session,false,labels[code]||'語音辨識暫時無法繼續，請重新點擊麥克風。');
    };
    recognition.onend=()=>{
      if(voiceSession!==session || !session.requested) return;
      if(document.getElementById(session.targetId)!==session.input){stopVoiceDictation(true);return;}
      // 某些瀏覽器即使 continuous=true，停頓或單段時限仍會讓辨識自行結束。
      // 為避免短時間無限重啟導致反覆請求權限，快速異常結束最多重試三次。
      session.rapidRestarts = Date.now()-startAt<900 ? session.rapidRestarts+1 : 0;
      if(session.rapidRestarts>=3){
        voiceSession=null;session.requested=false;
        setVoiceUI(session,false,'瀏覽器多次中斷語音辨識。請確認已允許本站使用麥克風，再重試。');
        return;
      }
      setVoiceUI(session,true,'正在接續聆聽… 要結束請按紅色停止鍵。');
      session.restartTimer=setTimeout(()=>startVoiceSegment(session),350);
    };
    recognition.start();
  }catch(_){
    if(voiceSession===session){
      session.requested=false;voiceSession=null;
      setVoiceUI(session,false,'無法啟動語音辨識。請確認網站麥克風權限及瀏覽器支援狀態。');
    }
  }
}

function initFirstStep() {
  stopInitialVoice();
  document.body.classList.remove("report-mode");
  window.__lastOpinionText = "";
  try { __hasArmedSuggestScroll = false; } catch (_) {}
  window.__hasShownSuggestPrompt = false;
  window.removeEventListener("scroll", handleSuggestScroll);
  currentStep = -1;
  detectedCaseType = '';
  initialQuestionText = '';
  scenarioOptions = [];
  selectedScenario = '';
  customScenario = '';
  followups = [];
  answersMeta.length = 0;
  window.__pickedTemplate = "";
  window.__legalPath = "";
  window.__forcedCaseType = "";
  renderCaseSummary();

  stepContainer.innerHTML = `
       <label style="color:var(--primary)">請描述您的法律問題（例如：我買的房子交屋後發現漏水）</label>
       ${initialQuestionInputMarkup()}
       <div id="inputLiveHint" class="hint-mini" style="display:none; margin-top:10px; line-height:1.6;">我正在整理你的重點，等等會用幾個問題幫你釐清。</div>
       <div class="encouragement">✍️ 請盡量具體描述，有助於後續問答準確</div>

       <div class="buttons" style="margin-top:20px;">
         <button class="primary-cta" onclick="submitInitialQuestion()">
           <span class="material-icons cta-arrow">arrow_forward</span>
           <span>開始分析</span>
         </button>
       </div>
     `;
  setProgress(0, ""); // 0/4
  attachInitialTypingHint();
}

function setProgress(stepNum, text) {
  // stepNum: 0..3
  const pct = Math.max(0, Math.min(100, (stepNum / 3) * 100));const prog = document.getElementById("progress");
  if (prog) prog.style.width = pct + "%";
  const encour = document.getElementById("encouragement");
  if (encour) encour.innerText = text || "";
}


function hideHeroHighlights(){
  try{
    var h = document.querySelector('.hero-highlights');
    if (h) h.style.display = 'none';
  }catch(e){}
}

// === Low-interference instant feedback: show a soft hint after user starts typing ===
var __typingHintTimer = null;
function attachInitialTypingHint(){
  try {
    const inputEl = document.getElementById("initialQuestion");
    const hintEl = document.getElementById("inputLiveHint");
    if (!inputEl || !hintEl) return;

    // avoid duplicate bindings
    if (inputEl.__hintBound) return;
    inputEl.__hintBound = true;

    const handler = () => {
      const v = (inputEl.value || "").trim();
      if (!v){
        hintEl.style.display = "none";
        if (__typingHintTimer){ clearTimeout(__typingHintTimer); __typingHintTimer = null; }
        return;
      }
      if (__typingHintTimer){ clearTimeout(__typingHintTimer); }
      __typingHintTimer = setTimeout(() => {
        const vv = (inputEl.value || "").trim();
        hintEl.style.display = vv ? "block" : "none";
      }, 1200);
    };

    inputEl.addEventListener("input", handler);
    // init state
    handler();
  } catch (e) {
    console.warn("attachInitialTypingHint:", e);
  }
}


async function actuallySubmitInitialQuestion() {
  stopInitialVoice();
  const inputEl = document.getElementById("initialQuestion");
  const input = (inputEl ? inputEl.value.trim() : "");
  if (!input) {
    alert("⚠️ 請輸入問題後再繼續！");
    return;
  }
  initialQuestionText = input;

  // ✅ 已完全取消「情境聚焦」：第一段輸入後直接進入三題釐清問題
  // 由第二階段原本的指令（confirmScenarioAndBuildFollowups）負責生成追問
  await confirmScenarioAndBuildFollowups(true);
}

function submitInitialQuestion() {
  const inputEl = document.getElementById("initialQuestion");
  const input = (inputEl ? inputEl.value.trim() : "");
  if (!input) {
    alert("⚠️ 請輸入問題後再繼續！");
    return;
  }
  // 顯示 LINE 綁定提醒，確保加入後再開始 AI 分析
  
if(window.__pendingOpinionGeneration){
  window.__pendingOpinionGeneration = false;
  continueGenerateOpinionAfterLine();
}else{
  actuallySubmitInitialQuestion();
}

}


function showLoading(message) {
  stopVoiceDictation(true);
  if (!stepContainer) return;

  // 第一次釐清問題讀秒 12 秒、第二次意見書讀秒 18 秒。這是進度提示，非保證 API 完成時間。
  let sec = 8;
  const msg = String(message || "");
  if (msg.includes("釐清問題")) {
    sec = 12;
  } else if (msg.includes("法律意見書")) {
    sec = 18;
  }

  // 清理舊的讀秒計時器（若有的話）
  try {
    if (window.__loadingCountdownTimer) {
      clearInterval(window.__loadingCountdownTimer);
      window.__loadingCountdownTimer = null;
    }
  } catch (e) {}

  const isOpinion = msg.includes("法律意見書");
  stepContainer.innerHTML = `
    <div class="loading">
      <div class="loading-title">${escapeHtml(msg)}</div>
      <div class="loading-subtitle">
        ${isOpinion ? '正在將案件脈絡整理為四大章節的法律分析報告。' : '為了讓後續建議更精準，正在整理你提供的重點。'}
      </div>
      <ul class="loading-steps">
        ${isOpinion ? `
        <li>① 整理案件事實與爭議焦點</li>
        <li>② 彙整法律依據及初步分析</li>
        <li>③ 整理建議行動與蒐證清單</li>` : `
        <li>① 讀取並理解你的敘述重點</li>
        <li>② 彙整需要確認的關鍵細節</li>
        <li>③ 生成下一步要回答的重點問題</li>`}
      </ul>
      <div id="loadingCountdown" class="loading-countdown" aria-live="polite"></div>
    </div>
  `;

  const countdownEl = document.getElementById("loadingCountdown");
  if (!countdownEl) return;

  function updateCountdown() {
    if (!countdownEl) return;
    if (sec > 0) {
      countdownEl.textContent = `分析進度：${sec} 秒`;
      sec -= 1;
    } else {
      countdownEl.textContent = "分析仍在進行，實際時間以系統回應為準…";
      try {
        if (window.__loadingCountdownTimer) {
          clearInterval(window.__loadingCountdownTimer);
          window.__loadingCountdownTimer = null;
        }
      } catch (e) {}
    }
  }

  updateCountdown();
  window.__loadingCountdownTimer = setInterval(updateCountdown, 1000);
}


function clearLoadingTimer() {
  if (window.__loadingCountdownTimer) clearInterval(window.__loadingCountdownTimer);
  window.__loadingCountdownTimer = null;
}

function hideLoading() {
  stopInitialVoice();
  clearLoadingTimer();
  // 用於「顯示 overlay 前」避免 loading 狀態卡死（例如：外遇/不忠多路徑選擇）
  // 只在目前畫面確實是 loading 時，才把 UI 恢復成「初始輸入」狀態；避免影響既有流程。
  try {
    if (!stepContainer) return;
    const isLoading = !!stepContainer.querySelector('.loading');
    if (!isLoading) return;

    stepContainer.innerHTML = `
      <label style="color:var(--primary)">請描述您的法律問題（例如：我買的房子交屋後發現漏水）</label>
      ${initialQuestionInputMarkup()}
      <div class="encouragement">✍️ 請盡量具體描述，有助於後續問答準確</div>

      <div class="buttons" style="margin-top:20px;">
        <button onclick="submitInitialQuestion()">➡️ 開始分析</button>
      </div>
    `;
    const inputEl = document.getElementById("initialQuestion");
    if (inputEl && typeof initialQuestionText === "string") inputEl.value = initialQuestionText;
    setProgress(0, "");
    attachInitialTypingHint();
  } catch (e) {
    // 保底：不讓任何錯誤阻斷主流程
    console.warn("hideLoading fallback:", e);
  }
}

function recoverInitialQuestion() {
  const saved = initialQuestionText;
  initFirstStep();
  initialQuestionText = saved;
  const input = document.getElementById("initialQuestion");
  if (input) input.value = saved;
}

function showError(message) {
  clearLoadingTimer();
  stepContainer.innerHTML = `
    <div class="loading">${escapeHtml(message)}</div>
    <div class="buttons" style="margin-top:20px;">
      <button onclick="recoverInitialQuestion()">🔄 重新開始</button>
    </div>`;
}

function renderScenarioStep() {
  stopVoiceDictation(true);
  hideHeroHighlights();

  currentStep = 0;
  setProgress(1, "第 1 步／3：正在釐清案件核心，通常只需要幾秒鐘");

  const cards = (scenarioOptions.length ? scenarioOptions : ["（情境A）", "（情境B）", "（情境C）"])
    .map((s, idx) => `
      <button class="opt-btn layer-fact ${selectedScenario === s ? "selected" : ""}" onclick="pickScenario(${idx})">
        <div class="opt-inner">
          <div class="opt-badges">
            <span class="opt-badge fact">事實聚焦</span>
            <span class="opt-picked-tag"><span class="material-icons" style="font-size:16px;">check_circle</span>已選擇</span>
          </div>
          <div class="opt-text">${escapeHtml(s)}</div>
        </div>
      </button>
    `).join("");

  stepContainer.innerHTML = `
    <label>情境式聚焦</label>

    <div class="opt-custom">
      <div style="font-weight:700; color:var(--primary); margin:12px 0 8px;">
        下面選項會聚焦您的問題，若不符合，您可在這裡補充及修改（大致相符可略過）
      </div>
      <textarea id="customScenario" oninput="onCustomScenarioInput()" placeholder="請輸入"
        style="min-height:120px;">${escapeHtml(customScenario || "")}</textarea>
      <div class="hint-mini" style="margin-top:6px;">
        你可以只填寫上面的補充說明，或同時勾選底下情境，兩種方式都可以。
      </div>
    </div>

    <div class="opt-grid" id="scenarioGrid">
      ${cards}
    </div>

    <div style="margin-top:12px;font-size:13px;color:var(--text-muted);line-height:1.6;">
      ※ 以下內容為情境化示意，實際事實仍以你提供的案件經過為準。
    </div>

    <div class="buttons" style="margin-top:18px;">
      <button onclick="initFirstStep()">⬅️ 重新輸入</button>
      <button onclick="confirmScenarioAndBuildFollowups()">下一步</button>
    </div>
  `;
  renderCaseSummary();
  persistMeta();
}

function pickScenario(index){
  const s = scenarioOptions[index];
  selectedScenario = s;
  const cs = document.getElementById("customScenario");
  if (cs) cs.value = "";
  customScenario = "";
  // refresh selected style
  renderScenarioStep();
  renderCaseSummary();
  persistMeta();
}

let followupsPending = false;
async function confirmScenarioAndBuildFollowups(directFromInitial) {
  if (followupsPending) return;
  let chosen = "";
  if (directFromInitial) {
    // 直接用使用者第一段原始輸入當作「主要情境」占位，維持第二階段 prompt 不變
    chosen = (initialQuestionText || "").trim();
    selectedScenario = chosen;
    customScenario = "";
  } else {
    const cs = document.getElementById("customScenario");
    customScenario = (cs ? cs.value.trim() : "");
    chosen = (selectedScenario || customScenario).trim();
  }
renderCaseSummary();
  persistMeta();
  if (!chosen) {
    alert("⚠️ 請先輸入問題後再繼續。");
    return;
  }

  // 改版說明：
  // 不再優先使用 LAWAI_SCENARIO_ASSETS 的本地模板，
  // 一律改由 AI 依照指令動態生成「3 題複合式追問＋情境式選項」，
  // 讓題目內容不受固定類型限制（可通用於各種案件）。

  followupsPending = true;
  window.LawAIRuntime.track("ai_start", "report");
  showLoading("AI 正在生成 3 題釐清問題，請稍候...");
  try {
    const prompt = `你是一位熟悉台灣法律的「執業律師助理」。你的任務是像律師問話一樣，把事實問清楚，暫時不要下任何法律結論。

使用者已在前一階段確認，本案目前主要情境為：
「${chosen}」

使用者第一次原始描述如下：
「${initialQuestionText}」

使用者在第二次輸入框補充的內容如下（若有）：
「${customScenario || '（目前尚未補充額外說明）'}」

（案件類型僅供參考，不能被限制）
系統推測案件類型為：「${detectedCaseType || '尚未明確分類'}」

【你的任務】
請設計「3 組追問」，每一組必須包含：

一、每組是一個自然連貫的問題，最多包含兩個相關問句（共 1～2 行）
第 1 行：直接提出最重要的具體問題，以問號結尾。
第 2 行：必要時再補充一個與第一句直接相關的短問句，以問號結尾；若無必要就省略。
※ 固定三組，全部合計最多六個問句。不得再加主題句、第三個問句、子題編號、星號或其他 Markdown 符號。
※ 每組合計以 40～60 字為原則，最多 80 字；簡單問題可更短。用自然、簡明、容易回答的臺灣口語，不使用冗長的法律術語或一連串細節。
※ 如有第二句，請以 JSON 字串中的換行跳脫字元分隔。不得在同一句內堆疊多個獨立問題。
※ 原始描述或已確認補充中已回答的事實不再重問；優先釐清會實際影響法律判斷的未知事項。
※ 例如：遭法院拍賣的是您的土地持分，還是其他共有人持分？下一行：目前拍賣程序進行到哪個階段？

二、對應的 3 個情境式回答選項（皆為「第一人稱敘述句」，不能是問句）
1. 每個選項至少 80 字、最多 100 字，聚焦已知人物、行為、爭議及目前處理情況；時間區段、金額、對象等細節，只有使用者已提供時才能寫成確定事實。資訊不足時，以「可能」「尚待確認」標明待釐清事項，絕不可虛構具體數字或事件。
2. 不得使用「通常」「一般來說」「很多人」「常見情況」等抽象概括語。
3. 不得將使用者未提及的情節當作既定事實。若使用者描述簡略，可以在原有案件人物、爭議關係及事件脈絡內，提出三種合理的可能分支，協助使用者辨認自己的情況；每種分支只是待確認情境，不得自創無關人物、動機、地點或具體經過。
4. 三個選項之間必須呈現「不同的事實組合」或「不同的處理策略」，不可只改幾個字。若本組有兩個問句，選項應盡量同時涵蓋兩個詢問重點；無法確認的部分明確保留未知，不得代替用戶作答。

三、追問層次設定（請內化於問題設計中，不要明寫在文字裡）
第 1 組追問：偏重「事實釐清」，聚焦時間、地點、流程、金額與證據。
第 2 組追問：偏重「責任與風險」，釐清各方行為、約定內容與可能爭議點。
第 3 組追問：偏重「目前處理狀態與期待目標」，了解用戶目前已有的動作與真正想要的結果。

【禁止事項】
1. 不得出現具體日期或時間（例如「2023 年 5 月」「晚上 8 點」），如有需要僅可使用「之前」「近期」「這段時間」等相對描述。
2. 不得評論誰對誰錯，不得出現「應該勝訴」「法院會怎麼判」等字眼。
3. 不得指示具體行動（例如「你應該立刻提告」「你最好去報警」），只需把事實問清楚。
4. 不得使用「如果」「假設」杜撰與原始案件無關的情節。允許在使用者已提供的脈絡內以「可能」「尚待確認」呈現合理分支；語句不得使推測看起來已獲使用者證實。

【輸出格式】
只輸出以下 JSON，不要加註解、不要加程式碼圍欄：

{
  "status": "法律問題",
  "questions": [
    { "q": "一個自然問句，必要時換行補充第二個短問句", "options": ["選項1","選項2","選項3"] },
    { "q": "一個自然問句，必要時換行補充第二個短問句", "options": ["選項1","選項2","選項3"] },
    { "q": "一個自然問句，必要時換行補充第二個短問句", "options": ["選項1","選項2","選項3"] }
  ]
}
`;

    const res = await window.LawAIRuntime.request("https://flask-law-ai.onrender.com/airobot/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6-luna",
        messages: [{ role: "user", content: prompt }]
      })
    });

    const data = await res.json();
    if (!data.choices || !data.choices[0]?.message?.content) {
      throw new Error("AI 回傳格式錯誤：" + JSON.stringify(data));
    }

    const content = data.choices[0].message.content.trim();
    let jsonText = content;

    const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) jsonText = fenceMatch[1].trim();
    if (!/^\s*[\{\[]/.test(jsonText)) {
      const start = jsonText.indexOf('{');
      const end = jsonText.lastIndexOf('}');
      if (start >= 0 && end > start) jsonText = jsonText.slice(start, end + 1);
    }

    let payload;
    try { payload = JSON.parse(jsonText); }
    catch (e) {
      console.error("AI 回覆格式驗證失敗。");
      throw new Error("AI 回傳非 JSON。");
    }

    if (payload.status === "法律問題" && Array.isArray(payload.questions) && payload.questions.length === 3) {
      followups = payload.questions.map(item => ({
        q: normalizeFollowupQuestion(cleanPunct(String(item.q || "").trim())),
        options: enforceOptionLengths(Array.isArray(item.options) ? item.options.map(t => String(t || "").trim()) : [])
      }));

      // 初始化每題的 meta 狀態
      answersMeta.length = 0;
      for (let i = 0; i < followups.length; i++) {
        answersMeta.push({ selectedIndex: -1, selectedText: "", customText: "", layer: getLayerForFollowup(i) });
      }

      currentStep = 1;
      renderFollowupStep();
    } else {
      showError("AI 回傳格式異常，請重新嘗試。");
    }
  } catch (err) {
    showError("生成追問選項時發生錯誤，請重新嘗試。");
    console.error(err);
  } finally {
    followupsPending = false;
    clearLoadingTimer();
  }
}

// V3.3：每階段顯示一個自然問題，至多兩個問句，不加子題編號。
function normalizeFollowupQuestion(question) {
  const raw = String(question || "").replace(/\*+|__/g, "").replace(/<br\s*\/?\s*>/gi, "\n").replace(/\r\n?/g, "\n");
  const lines = raw.split(/\n+/).map(line => line.trim().replace(/^\s*(?:(?:（[一二三四五六七八九十\d]+）|\([一二三四五六七八九十\d]+\)|[一二三四五六七八九十\d]+[、.．]|[-•])\s*)+/u, "").trim()).filter(Boolean);
  const joined = lines.join("\n");
  const sentences = (joined.match(/[^？?\n]+[？?]?/g) || []).map(line => line.trim()).filter(Boolean);
  const questions = sentences.filter(line => /[？?]$/.test(line));
  return (questions.length ? questions : sentences).slice(0, 2).join("\n");
}

function renderFollowupQuestion(question) {
  return normalizeFollowupQuestion(question).split("\n").filter(Boolean)
    .map(line => '<div class="followup-question-row"><span class="followup-question-text">' + escapeHtml(line) + '</span></div>').join("");
}

function renderFollowupStep() {
  stopVoiceDictation(true);
  clearLoadingTimer();
  const idx = currentStep - 1; // 0..2
  const item = followups[idx] || { q: "", options: [] };
  const meta = answersMeta[idx] || { selectedIndex: -1, selectedText: "", customText: "", layer: getLayerForFollowup(idx) };

  setProgress(1 + idx, [
    "第 1 步／3：先把事實與背景問清楚（越具體越好）",
    "第 2 步／3：再確認責任歸屬與關鍵爭點",
    "第 3 步／3：最後補齊損害、證據與目前處理進度"
  ][idx] || "");
const opts = (item.options.length ? item.options : ["（選項1）","（選項2）","（選項3）"]).map((t, i) => {
    const selected = meta.selectedIndex === i;
    const layerKey = getLayerForFollowup(idx);
    const badgeClass = layerKey === "fact" ? "fact" : (layerKey === "resp" ? "resp" : "dmg");
    const badgeText = layerKey === "fact" ? "事實" : (layerKey === "resp" ? "責任" : "結論");
    return `<button class="opt-btn layer-${badgeClass} ${selected ? "selected" : ""}" onclick="pickFollowupOption(${idx}, ${i})">
      <div class="opt-inner">
        <div class="opt-badges">
          <span class="opt-badge ${badgeClass}">${badgeText}</span>
          <span class="opt-picked-tag"><span class="material-icons" style="font-size:16px;">check_circle</span>已選擇</span>
        </div>
        <div class="opt-text">${escapeHtml(t)}</div>
      </div>
    </button>`;
  }).join("");

  let navButtons = "";
  if (currentStep > 0) navButtons += `<button onclick="prevStep()">⬅️ 上一步</button>`;
  navButtons += `<button onclick="nextStep()">➡️ 下一步</button>`;

  stepContainer.innerHTML = `
    <label>第 ${idx + 1} 題（情境選項）</label>
    <div style="margin:4px 0 10px;">
      <span class="stage-chip ${getLayerForFollowup(idx)==="fact"?"fact":(getLayerForFollowup(idx)==="meta"?"meta":"logic")}">
        <span class="material-icons" style="font-size:18px;margin-right:4px;">account_tree</span>
        邏輯判斷層：${layerLabel(getLayerForFollowup(idx))}
      </span>
    </div>
    <div class="followup-question">${renderFollowupQuestion(item.q)}</div>

    <div class="opt-custom">
      <div style="font-weight:700; color:var(--primary); margin:16px 0 8px;">
        請選擇最接近實際情況的情境；選項僅供辨認，未必完全符合。若有不同或尚未確認的細節，請在這裡補充或更正。
      </div>
      <div class="voice-input-with-mic followup-input-with-mic">
        <textarea
          id="customAnswer"
          oninput="onCustomAnswerInput(${idx})"
          placeholder="請輸入...."
          style="min-height:140px;"
          aria-label="第 ${idx + 1} 題補充說明"
        >${escapeHtml(meta.customText || "")}</textarea>
        ${voiceButtonMarkup('followupVoiceButton','customAnswer')}
      </div>
      <div id="followupVoiceStatus" class="voice-input-status" role="status" aria-live="polite"></div>
      <div class="hint-mini">
        （你可以只輸入文字、只選情境，或兩者都填寫）
      </div>
    </div>

    <div class="opt-grid">
      ${opts}
    </div>

    <div class="buttons" style="margin-top:18px;">${navButtons}</div>
  `;
  renderCaseSummary();
  persistMeta();
}

function pickFollowupOption(qIndex, optIndex){
  const item = followups[qIndex];
  if (!item) return;
  const text = (item.options && item.options[optIndex]) ? item.options[optIndex] : "";
  answersMeta[qIndex] = answersMeta[qIndex] || { selectedIndex: -1, selectedText: "", customText: "", layer: getLayerForFollowup(qIndex) };
  answersMeta[qIndex].selectedIndex = optIndex;
  answersMeta[qIndex].selectedText = text;

  // rerender to show selected style
  renderFollowupStep();
  renderCaseSummary();
  persistMeta();
}

function nextStep() {
  stopVoiceDictation(true);
  // ✅ 已取消「情境聚焦」：不再存在 currentStep === 0
const idx = currentStep - 1;
  const ta = document.getElementById("customAnswer");
  const custom = (ta ? ta.value.trim() : "");
  if (answersMeta[idx]) answersMeta[idx].customText = custom;
  renderCaseSummary();
  persistMeta();

  const hasChoice = answersMeta[idx] && answersMeta[idx].selectedIndex >= 0;
  const hasCustom = !!custom;

  if (!hasChoice && !hasCustom) {
    alert("⚠️ 請先點選一個選項，或在下方補充一句後再繼續。");
    return;
  }

  if (currentStep < 3) {
    currentStep++;
    renderFollowupStep();
  } else {
    // all done
    setProgress(3, "第 3 步／3：快完成了，這會影響後續建議精準度");
    showDisclaimerThenGenerate();
  }
}

function prevStep() {
  stopVoiceDictation(true);
  if (currentStep === 1) {
    // 回到第一步（重新輸入）
    initFirstStep();
    return;
  }
if (currentStep > 1) {
    currentStep--;
    renderFollowupStep();
  }
}

// HTML escape to prevent layout break
function escapeHtml(str){
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


async function generateFinalOpinion() {
  if (opinionPending || window.__pendingOpinionGeneration) return;
  // 新流程：先要求加入 LINE，再生成法律意見書
  window.__pendingOpinionGeneration = true;
  showLineBindModal();
  return;
}

let opinionPending = false;
async function continueGenerateOpinionAfterLine(){
  stopVoiceDictation(true);
  if (opinionPending) return;
  opinionPending = true;

  showLoading("AI 正在產生法律意見書中...");
  const encourEl = document.getElementById("encouragement");
  encourEl.innerText = "⛔本服務僅提供一般性資訊，內容並未涵蓋台灣法律之所有條文與適用，僅供參考。";
  encourEl.style.fontSize = "90%";
  encourEl.style.fontFamily = "'Noto Serif TC','Noto Sans TC',serif";

  try {
    const chosenScenario = (selectedScenario || customScenario || "").trim();

    const payload = {
      initialQuestion: (initialQuestionText || "").trim(),
      chosenScenario,
      followups,
      answersMeta: (answersMeta || []).map(m => ({
        selectedText: (m && m.selectedText ? m.selectedText : "").trim(),
        customText: (m && m.customText ? m.customText : "").trim()
      }))
    };

    const res = await window.LawAIRuntime.request("https://flask-law-ai.onrender.com/aireport/api/opinion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }, 150000); // Allow one queued 60s request plus the generation deadline.

    if (!res.ok) {
      throw new Error("後端回應錯誤：" + res.status);
    }

    const data = await res.json();
    const opinion = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || "").replace(/\*{2,}/g, "").trim();

    if (!opinion) {
      throw new Error("AI 回傳內容為空");
    }

    clearLoadingTimer();
    window.__lastOpinionText = opinion;
    const formattedOpinion = window.LawAIReport.render(opinion, {
      initialQuestion: initialQuestionText,
      detectedCaseType: detectedCaseType
    });
    window.LawAIRuntime.track("ai_complete", "report");

    // Hide the auto-generated case summary panel for a cleaner final opinion
    const _csp = document.getElementById("caseSummaryPanel");
    if (_csp) { _csp.style.display = "none"; }

    document.body.classList.add("report-mode");
    stepContainer.innerHTML = `
      <div id="opinionDocument">${formattedOpinion}</div>
      <div class="report-action-buttons" role="group" aria-label="法律意見書後續操作">
        <button class="report-download" onclick="downloadPDF()"><span class="report-button-icon" aria-hidden="true">${window.LawAIReport.icon("pdf")}</span>下載 PDF 版本</button>
        <button class="report-contact" onclick="sendToLawyer()"><span class="report-button-icon" aria-hidden="true">${window.LawAIReport.icon("mail")}</span>免費發送律師諮詢</button>
        <button class="report-restart" onclick="confirmRestart()"><span class="report-button-icon" aria-hidden="true">${window.LawAIReport.icon("refresh")}</span>重新開始諮詢</button>
      </div>
    `;

    setProgress(3, "✅ 法律意見書已完成！");
    armSuggestAfterOpinion();
  } catch (err) {
    if (err.message === "HTTP 504") {
      showError("法律意見書生成逾時，已保留本頁回答。請稍後再試。");
      const retry = document.createElement("button");
      retry.textContent = "重試生成";
      retry.onclick = continueGenerateOpinionAfterLine;
      stepContainer.querySelector(".buttons").prepend(retry);
    } else {
      showError("未取得法律意見書，請稍後確認處理結果，請勿連續送出。");
    }
    console.error(err);
  } finally {
    opinionPending = false;
    clearLoadingTimer();
  }
}

function formatOpinion(text) {
  text = cleanPunct(text || "");
  const sections = text.split(/\n(?=[一二三四五]、)/g);

  let html = '';
  sections.forEach(rawSection => {
    const section = (rawSection || '').trim();
    if (!section) return;

    // 若開頭僅有「法律意見書」等標題字樣，直接略過，不顯示於畫面
    if (section === "法律意見書" ||
        section === "【法律意見書】" ||
        /^法律意見書[\s\-–—]*$/.test(section)) {
      return;
    }

    const titleMatch = section.match(/^([一二三四五]、[^:：]+)[:：]?/);
    if (titleMatch) {
      const title = titleMatch[1];
      const content = section.replace(titleMatch[0], '').trim();

      html += `
        <div class="opinion-section">
          <h3>${escapeHtml(title)}</h3>
          <div style="white-space: pre-wrap;">${escapeHtml(content)}</div>
        </div>
      `;
    } else {
      html += `<div style="white-space: pre-wrap; margin-bottom: 24px;">${escapeHtml(section)}</div>`;
    }
  });

  return html;
}


// V2.9：直接下載 PDF，不再以列印視窗代替套件匯出。
let pdfPending = false;
async function downloadPDF() {
  if (pdfPending) return;
  const content = document.getElementById('opinionDocument');
  if (!content || !content.querySelector('.law-report')) {
    alert('請先完成法律意見書，再下載 PDF。');
    return;
  }
  pdfPending = true;
  const buttons = Array.from(document.querySelectorAll('[onclick="downloadPDF()"]'));
  buttons.forEach(b => { b.disabled = true; b.setAttribute('aria-busy', 'true'); });
  try {
    if (!window.LawAIStandalonePdf?.save) throw new Error('PDF 匯出模組未載入，請確認 aireport.js 已部署。');
    await window.LawAIStandalonePdf.save(content);
    window.LawAIRuntime?.track?.('pdf_download','report');
  } catch (error) {
    window.LawAIRuntime?.track?.('pdf_error','report');
    console.error('PDF 直接下載失敗', error);
    alert('PDF 下載未完成：'+(error?.message || '請重新整理頁面後再試。'));
  } finally {
    pdfPending = false;
    buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
  }
}


function sendToLawyer() {
  alert("📨 免費發送律師諮詢功能尚未實作");
}

function applyForLawsuit() {
  alert("📝 申請訴狀撰寫功能尚未實作");
}


// ---- next script block ----



let __hasShownSuggestPrompt = false;
let __hasArmedSuggestScroll = false;
let __suggestTimerId = null;

function armSuggestAfterOpinion() {
  if (__hasArmedSuggestScroll || __hasShownSuggestPrompt) return;
  __hasArmedSuggestScroll = true;
  window.addEventListener("scroll", handleSuggestScroll, { passive: true });
}

function handleSuggestScroll() {
  if (!__hasArmedSuggestScroll || __hasShownSuggestPrompt) return;

  const scrollBottom = window.innerHeight + window.scrollY;
  const docHeight = Math.max(document.documentElement.scrollHeight || 0, document.body.scrollHeight || 0);

  // 一拉到最底部就立刻彈出提示視窗（不再等待 10 秒）
  if (scrollBottom >= docHeight - 10) {
    __hasArmedSuggestScroll = false;
    window.removeEventListener("scroll", handleSuggestScroll);
    try {
      showSuggestPrompt();
    } catch (e) {
      console.warn("showSuggestPrompt error:", e);
    }
  }
}

function showSuggestPrompt() {
  if (window.__hasShownSuggestPrompt) return;
  window.__hasShownSuggestPrompt = true;

  const overlay = document.getElementById("suggestLawyerPrompt");
  if (overlay) {
    overlay.style.display = "block";
  }
}

function closeSuggestPrompt() {
  const overlay = document.getElementById("suggestLawyerPrompt");
  if (overlay) {
    overlay.style.display = "none";
  }
}

function goToLawyerFromPrompt() {
  closeSuggestPrompt();
  try {
    openModal();
  } catch (e) {
    console.error("openModal error from suggest prompt:", e);
  }
}

function openModal() {
  __hasArmedSuggestScroll = false;
  __hasShownSuggestPrompt = true;
  window.__hasShownSuggestPrompt = true;
  window.removeEventListener("scroll", handleSuggestScroll);
  closeSuggestPrompt();
  document.getElementById("lawyerModal").style.zIndex = "1005";
  document.getElementById("lawyerModal").style.display = "block";
  setupContactFormValidation();
}
function closeModal() {
  document.getElementById("lawyerModal").style.display = "none";
}
function sendToLawyer() {
  openModal();
}
function setupContactFormValidation(){
  const nameEl = document.getElementById("userName");
  const phoneEl = document.getElementById("userPhone");
  const lineEl = document.getElementById("userLine");
  const hintBox = document.getElementById("contactHint");
  const submitBtn = document.querySelector('#lawyerModal button:last-child');

  function validate(){
    const ok = nameEl.value.trim() && (phoneEl.value.trim() || lineEl.value.trim());
    if (submitBtn){
      submitBtn.disabled = !ok;
      submitBtn.style.opacity = ok ? "1" : ".6";
      submitBtn.style.cursor = ok ? "pointer" : "not-allowed";
    }
    if (hintBox){
      if (ok){
        hintBox.style.background = "#F3F9FC";
        hintBox.style.color = "#004B6B";
        hintBox.style.borderColor = "rgba(0,75,107,.15)";
        hintBox.innerHTML = '資料完整，您可以送出 👍';
      } else {
        hintBox.style.background = "#FFFDF5";
        hintBox.style.color = "#92400E";
        hintBox.style.borderColor = "rgba(245,158,11,.35)";
        hintBox.innerHTML = '請完成必填：稱呼 ＋（聯絡電話 或 LINE ID 擇一）。';
      }
    }
  }
  [nameEl, phoneEl, lineEl].forEach(el => {
    if (el){ el.addEventListener('input', validate); }
  });
  validate();
}
let lawyerSendPending = false;
function submitToLawyer() {
  if (lawyerSendPending) return;

  const name = document.getElementById("userName").value.trim();
  const phone = document.getElementById("userPhone").value.trim();
  const line = document.getElementById("userLine").value.trim();
  const hintBox = document.getElementById("contactHint");
  if (!name || (!phone && !line)) {
    if (hintBox) {
      hintBox.style.background = "#FFF4F4";
      hintBox.style.color = "#B91C1C";
      hintBox.style.borderColor = "rgba(239,68,68,.45)";
      hintBox.innerHTML = '請填寫<strong>稱呼</strong>，並於<strong>聯絡電話</strong>或<strong>LINE ID</strong>擇一填寫後再送出。';
    }
    return;
  }
  
  // 台灣電話格式驗證（嚴格：手機 10 碼、09 開頭；否則走市話規則）
  // 手機驗證使用純數字；市話允許 "-" 或空白
  const digitsOnly = phone.replace(/[^\d]/g, "");
  let validPhone = false;
  if (phone) {
    if (digitsOnly.startsWith("09")) {
      // 嚴格：09 開頭且總長度必須為 10 碼
      validPhone = /^09\d{8}$/.test(digitsOnly);
    } else {
      // 市話：0 開頭但排除 09，區碼 1–3 碼，可含 - 或空白，號碼 6–8 碼
      validPhone = /^0(?!9)\d{1,3}[-\s]?\d{6,8}$/.test(phone);
    }
  }
  if (phone && !validPhone) {
    if (hintBox) {
      hintBox.style.background = "#FFF4F4";
      hintBox.style.color = "#B91C1C";
      hintBox.style.borderColor = "rgba(239,68,68,.45)";
      hintBox.innerHTML = '請輸入正確的台灣電話號碼（手機 10 碼或市話）。';
    }
    const ss = document.getElementById("sendStatus");
    if (ss) ss.style.display = "none";
    return;
  }
if (hintBox) {
    hintBox.style.background = "#F3F9FC";
    hintBox.style.color = "#004B6B";
    hintBox.style.borderColor = "rgba(0,75,107,.15)";
    hintBox.innerHTML = '資料完整，您可以送出 👍';
  }
lawyerSendPending = true;
closeModal();
document.getElementById("sendStatus").style.display = "block";
document.getElementById("sendStatus").innerText = "📨 發送中，請稍候...";

  // 寄送完整生成原文，不由視覺化表格反推文字，避免漏段落。
  const plainText = (window.__lastOpinionText || document.getElementById('opinionDocument')?.innerText || '').trim();

  window.LawAIRuntime.request("https://flask-law-ai.onrender.com/api/email-text", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: name,
      phone: phone,
      line: line,
      text: plainText
    })
  }).then(async response => {
    const result = await response.json();
    if (response.ok && result.status === "ok") {
      window.LawAIRuntime.track("lawyer_send_success", "report");
      document.getElementById("sendStatus").innerHTML = '<span id="submitStatus">✅ 已成功寄出給律師！</span>';
    } else {
      document.getElementById("sendStatus").innerText = "❌ 發送失敗，請稍後再試。";
    }
  }).catch(error => {
    document.getElementById("sendStatus").innerText = "⚠️ 發送過程中發生錯誤。";
    console.error(error);
  }).finally(() => { lawyerSendPending = false; });
}


// ---- next script block ----


function showDisclaimerThenGenerate() {
  document.getElementById("aiDisclaimerModal").style.display = "block";
}

function proceedToGenerateOpinion() {
  document.getElementById("aiDisclaimerModal").style.display = "none";
  generateFinalOpinion();
}


// ---- next script block ----


function confirmRestart() {
  if (confirm("⚠️ 您確定要重新開始諮詢嗎？此操作將清除目前輸入的所有內容。")) {
    initFirstStep();
  }
}


// ---- next script block ----



function openNonLegalModal(){
  const overlay = document.getElementById('nonLegalOverlay');
  overlay.style.display='block';
  // trap focus on first actionable button
  const firstBtn = overlay.querySelector('.nl-btn.primary');
  if(firstBtn){ firstBtn.focus(); }
  // Clear input and reset progress similar to previous alert flow
  const inputEl = document.getElementById('initialQuestion');
  if (inputEl) inputEl.value = '';
  document.getElementById('step-container')?.scrollIntoView({ behavior: 'smooth' });
  const encour = document.getElementById('encouragement');
  if (encour) encour.innerText='';
  const prog = document.getElementById('progress');
  if (prog) prog.style.width='0%';
  // Re-init first step so layout resets
  initFirstStep();
}
function closeNonLegalModal(){
  const overlay = document.getElementById('nonLegalOverlay');
  overlay.style.display='none';
}
function focusFirstInput(){
  closeNonLegalModal();
  const inputEl = document.getElementById('initialQuestion');
  if(inputEl){ inputEl.focus(); }
}



// ---- next script block ----


// 顯示 LINE 綁定彈窗
function showLineBindModal(){
  var ov = document.getElementById("lineBindOverlay");
  if (ov) ov.style.display = "block";
}

// 關閉彈窗並繼續原本分析流程
function proceedAfterLine(){
  var ov = document.getElementById("lineBindOverlay");
  if (ov) ov.style.display = "none";
  // 回到原始的分析流程
  
if(window.__pendingOpinionGeneration){
  window.__pendingOpinionGeneration = false;
  continueGenerateOpinionAfterLine();
}else{
  actuallySubmitInitialQuestion();
}

}

// === Multi-path guard（多路徑導流）：避免一開始被單一路徑鎖死 ===
// === Multi-path guard（多路徑導流）：避免一開始被單一路徑鎖死 ===
// 規則：若輸入同時可能對應多個法律方向，先跳出「聚焦方向」讓使用者選擇。
// forcedKey 會直接對應 LAWAI_SCENARIO_ASSETS 的 key（可被模板套用）。

const MULTI_PATH_RULES = [
  {
    group: "婚姻/外遇",
    match: (s)=> /(外遇|出軌|劈腿|偷吃|不忠|通姦|小三|小王|第三者|婚外情)/.test(s) && /(太太|老婆|妻子|妻|老公|先生|丈夫|配偶|另一半|伴侶)/.test(s),
    paths: [
      { key:"離婚",      title:"離婚相關",    icon:"gavel",    tone:"fact", desc:"先釐清是否具離婚事由、是否要走協議/調解/訴訟，以及子女/財產/扶養等安排。" },
      { key:"侵害配偶權", title:"侵害配偶權", icon:"favorite", tone:"resp", desc:"聚焦第三者/配偶不法侵害之證據、精神慰撫金（賠償）請求，以及訴訟與和解策略。" }
    ]
  },
  {
    group:"金錢/借貸/詐騙",
    match:(s)=> /(借|欠|貸款|利息|本息|還款|催討|對方不還|匯款|轉帳|帳戶|詐騙|騙|投資|代購|保證獲利)/.test(s),
    paths:[
      { key:"借貸", title:"借貸/清償請求", icon:"payments", tone:"fact", desc:"以借貸合意與金流證明為主，先釐清借款事實、利息約定與催討紀錄。" },
      { key:"詐欺", title:"詐欺/刑事告訴", icon:"report",   tone:"resp", desc:"以詐欺構成與報案資料為主，先釐清對方話術、交付原因、收款帳戶與證據保存。" }
    ]
  },
  {
    group:"房屋/鄰損/公寓大廈",
    match:(s)=> /(漏水|滲水|壁癌|管線|修繕|鄰損|噪音|惡鄰|大樓|管委會|公設|公共區域|頂樓|陽台)/.test(s),
    paths:[
      { key:"房屋漏水", title:"房屋漏水/修繕", icon:"home",        tone:"fact", desc:"先釐清漏水來源、修繕責任、估價與通知紀錄，並做證據保全（照片/鑑定）。" },
      { key:"公寓大廈", title:"管委會/公設爭議", icon:"apartment", tone:"resp", desc:"聚焦規約/區分所有權人會議決議、管委會權限，以及管理費與修繕分擔。" }
    ]
  }
];

function detectMultiPathConfig(text){
  const s = String(text || "").trim();
  if (!s) return null;

  // 若使用者已強制選擇路徑，則不再彈出
  if ((window.__forcedCaseType || "").trim()) return null;

  for (const rule of MULTI_PATH_RULES){
    try{
      if (rule.match && rule.match(s)){
        const paths = (rule.paths || []).filter(p => p && p.key && p.title);
        if (paths.length >= 2){
          return {
            group: rule.group || "多路徑",
            hint: "你的描述可能同時落在多個法律方向。先選擇你現在最想聚焦的方向（後續仍可再切換）。",
            paths
          };
        }
      }
    }catch(e){}
  }
  return null;
}

function openLegalPathOverlay(config){
  const ov = document.getElementById("legalPathOverlay");
  if (!ov) return;

  const titleEl = document.getElementById("legalPathTitle");
  const hintEl  = document.getElementById("legalPathHint");
  const cardsEl = document.getElementById("legalPathCards");
  const explainEl = document.getElementById("legalPathExplain");

  if (explainEl) explainEl.style.display = "none";
  if (cardsEl) cardsEl.style.display = "grid";

  const group = (config && config.group) ? String(config.group) : "聚焦方向";
  const hint  = (config && config.hint) ? String(config.hint) : "";

  if (titleEl) titleEl.innerText = "請先選擇你要聚焦的方向（" + group + "）";
  if (hintEl) hintEl.innerText = hint || "先選擇最想聚焦的方向，避免系統一開始把方向鎖死。";

  if (cardsEl){
    cardsEl.innerHTML = "";
    const paths = (config && Array.isArray(config.paths)) ? config.paths : [];
    const col = Math.min(Math.max(paths.length, 2), 3);
    cardsEl.style.gridTemplateColumns = "repeat(" + col + ", minmax(0, 1fr))";

    paths.forEach((p)=>{
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "legal-path-card";
      btn.innerHTML = `
        <div class="legal-path-icon material-icons">${p.icon || "gavel"}</div>
        <div class="legal-path-title">${p.title || ""}</div>
        <div class="legal-path-desc">${p.desc || ""}</div>
      `;
      btn.addEventListener("click", ()=> selectLegalPath(p.title, p.key, group));
      cardsEl.appendChild(btn);
    });
  }

  ov.style.display = "block";
}

function closeLegalPathOverlay(){
  const ov = document.getElementById("legalPathOverlay");
  if (ov) ov.style.display = "none";
}

function showLegalPathExplain(){
  const box = document.getElementById("legalPathExplain");
  if (box) box.style.display = "block";
  const cards = document.getElementById("legalPathCards");
  if (cards) cards.style.display = "none";
}

// pathLabel: 使用者看到的文字；forcedKey: 資產 key（對應 LAWAI_SCENARIO_ASSETS）
function selectLegalPath(pathLabel, forcedKey, group){
  window.__legalPath = String(pathLabel || "").trim();
  window.__forcedCaseType = String(forcedKey || "").trim();
  window.__legalPathGroup = String(group || "").trim();

  try{
    const prev = JSON.parse(localStorage.getItem("lawai_answers_meta") || "{}");
    prev.legalPath = window.__forcedCaseType;
    prev.legalPathLabel = window.__legalPath;
    prev.legalPathGroup = window.__legalPathGroup;
    localStorage.setItem("lawai_answers_meta", JSON.stringify(prev));
  }catch(e){}

  closeLegalPathOverlay();
  // 回到原流程：繼續送出分析（此時 __forcedCaseType 已存在，不會再跳出 overlay）
  
if(window.__pendingOpinionGeneration){
  window.__pendingOpinionGeneration = false;
  continueGenerateOpinionAfterLine();
}else{
  actuallySubmitInitialQuestion();
}

}




function showDisclaimerAfterOpinion(){
  var m=document.getElementById("aiDisclaimerModal");
  if(m){m.style.display="block";}
}
function confirmDisclaimer(){
  var m=document.getElementById("aiDisclaimerModal");
  if(m){m.style.display="none";}
}
