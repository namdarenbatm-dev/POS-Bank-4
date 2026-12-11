const technoBrokerWorkbook = (() => {
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const officeRel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const chartNs = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
  const drawNs = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const drawSheetNs = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
  const color = ['0A6CC4','12A594','7C5CDB','E3961B','E5566D','168DA8','6279AB','884E9F','CFDBEB'];
  const fa = new Intl.NumberFormat('fa-IR');
  const styles = {plain:0,title:1,subtitle:2,header:3,integer:4,decimal:5,percent:6,kpi:7,phone:8,note:9,link:10,kpiLabel:11};

  function xml(value) {
    return String(value ?? '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
  }

  function col(index) {
    let name = '';
    for (let i=index+1;i>0;i=Math.floor((i-1)/26)) name=String.fromCharCode(65+(i-1)%26)+name;
    return name;
  }

  function cell(address,value,style) {
    if (value === null || value === undefined || value === '') return '<c r="'+address+'" s="'+style+'"/>';
    if (typeof value === 'number' && Number.isFinite(value)) return '<c r="'+address+'" s="'+style+'"><v>'+value+'</v></c>';
    return '<c r="'+address+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
  }

  function row(index,values,formats = [],height) {
    return '<row r="'+index+'"'+(height ? ' ht="'+height+'" customHeight="1"' : '')+'>'+
      values.map((value,i)=>cell(col(i)+index,value,formats[i] ?? styles.plain)).join('')+'</row>';
  }

  function relationships(entries) {
    return XML+'<Relationships xmlns="'+packageRel+'">'+entries.map(({id,type,target,external})=>
      '<Relationship Id="'+id+'" Type="'+officeRel+'/'+type+'" Target="'+xml(target)+'"'+(external?' TargetMode="External"':'')+'/>'
    ).join('')+'</Relationships>';
  }

  function worksheet({rows,widths,lastRow,lastCol,freeze=0,merge=[],table=false,drawing=false,links=[]}) {
    const pane = freeze ? '<pane xSplit="'+freeze+'" ySplit="4" topLeftCell="'+col(freeze)+'5" activePane="bottomRight" state="frozen"/>' : '';
    return XML+'<worksheet xmlns="'+main+'" xmlns:r="'+officeRel+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:'+lastCol+lastRow+'"/>'+
      '<sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0">'+pane+'</sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="20"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols>'+
      '<sheetData>'+rows.join('')+'</sheetData>'+
      (merge.length ? '<mergeCells count="'+merge.length+'">'+merge.map(ref=>'<mergeCell ref="'+ref+'"/>').join('')+'</mergeCells>' : '')+
      (links.length ? '<hyperlinks>'+links.map(([ref,id])=>'<hyperlink ref="'+ref+'" r:id="'+id+'"/>').join('')+'</hyperlinks>' : '')+
      '<pageMargins left="0.35" right="0.35" top="0.35" bottom="0.35" header="0.2" footer="0.2"/>'+
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="'+(drawing?'1':'0')+'"/>'+
      (drawing ? '<drawing r:id="rId1"/>' : '')+
      (table ? '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>' : '')+'</worksheet>';
  }

  function stylesXml() {
    const font = (size,color,bold=false,underline=false)=>'<font>'+(bold?'<b/>':'')+(underline?'<u/>':'')+'<sz val="'+size+'"/><color rgb="FF'+color+'"/><name val="Tahoma"/><family val="2"/></font>';
    const fill = c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>';
    const xf = (fontId,fillId,number=0,borderId=0,align='right',wrap=false,reading=2) =>
      '<xf numFmtId="'+number+'" fontId="'+fontId+'" fillId="'+fillId+'" borderId="'+borderId+'" xfId="0" applyAlignment="1"'+(number?' applyNumberFormat="1"':'')+
      (fillId?' applyFill="1"':'')+(fontId?' applyFont="1"':'')+(borderId?' applyBorder="1"':'')+'><alignment horizontal="'+align+'" vertical="center" readingOrder="'+reading+'"'+(wrap?' wrapText="1"':'')+'/></xf>';
    return XML+'<styleSheet xmlns="'+main+'"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.0#"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>'+
      '<fonts count="6">'+font(10,'173450')+font(17,'FFFFFF',true)+font(10,'D2E5FA')+font(11,'FFFFFF',true)+font(20,'07539A',true)+font(10,'0B57A1',false,true)+'</fonts>'+
      '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+fill('12395C')+fill('21649D')+fill('EAF3FA')+'</fills>'+
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD7E5F0"/></bottom><diagonal/></border></borders>'+
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
      '<cellXfs count="12">'+xf(0,0)+xf(1,2)+xf(2,2,0,0,'right',true)+xf(3,3,0,1,'right',true)+xf(0,0,164,0,'center')+
      xf(0,0,165,0,'center')+xf(0,0,166,0,'center')+xf(4,4,164,1,'center')+xf(0,0,49,0,'center',false,1)+xf(0,0,0,0,'right',true)+xf(5,0)+xf(0,4,0,0,'center')+'</cellXfs>'+
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';
  }

  function tableXml(id,name,headers,lastRow) {
    const ref='A4:'+col(headers.length-1)+lastRow;
    return XML+'<table xmlns="'+main+'" id="'+id+'" name="'+name+'" displayName="'+name+'" ref="'+ref+'" totalsRowShown="0">'+
      '<autoFilter ref="'+ref+'"/><tableColumns count="'+headers.length+'">'+headers.map((value,i)=>
        '<tableColumn id="'+(i+1)+'" name="'+xml(value)+'"/>').join('')+
      '</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>';
  }

  function chartXml(kind,title,counts,startColumn,name) {
    const pie = kind === 'pie';
    const cached = (items,numeric)=>'<c:'+ (numeric ? 'numCache' : 'strCache') +'>'+
      (numeric ? '<c:formatCode>0</c:formatCode>' : '')+'<c:ptCount val="'+items.length+'"/>'+
      items.map((item,i)=>'<c:pt idx="'+i+'"><c:v>'+xml(item)+'</c:v></c:pt>').join('')+'</c:'+(numeric ? 'numCache' : 'strCache')+'>';
    const last=counts.length+1;
    const source=(i)=>"'"+name+"'!$"+col(startColumn+i)+'$2:$'+col(startColumn+i)+'$'+last;
    const series='<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>تعداد شرکت</c:v></c:tx>'+
      (pie ? counts.map((_,i)=>'<c:dPt><c:idx val="'+i+'"/><c:spPr><a:solidFill><a:srgbClr val="'+color[i%color.length]+'"/></a:solidFill></c:spPr></c:dPt>').join('')
        : '<c:spPr><a:solidFill><a:srgbClr val="0A6CC4"/></a:solidFill></c:spPr>')+
      '<c:cat><c:strRef><c:f>'+xml(source(0))+'</c:f>'+cached(counts.map(x=>x[0]),false)+'</c:strRef></c:cat>'+
      '<c:val><c:numRef><c:f>'+xml(source(1))+'</c:f>'+cached(counts.map(x=>x[1]),true)+'</c:numRef></c:val></c:ser>';
    const labels = '<c:dLbls>'+(pie?'<c:numFmt formatCode="0.0%" sourceLinked="0"/>':'')+'<c:showLegendKey val="0"/><c:showVal val="'+(pie?'0':'1')+'"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="'+(pie?'1':'0')+'"/></c:dLbls>';
    const axes='<c:catAx><c:axId val="821"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:crossAx val="822"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="90"/></c:catAx>'+
      '<c:valAx><c:axId val="822"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="0" sourceLinked="0"/><c:crossAx val="821"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
    const content = pie
      ? '<c:pieChart><c:varyColors val="1"/>'+series+labels+'<c:firstSliceAng val="0"/></c:pieChart>'
      : '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+series+labels+'<c:gapWidth val="80"/><c:axId val="821"/><c:axId val="822"/></c:barChart>'+axes;
    return XML+'<c:chartSpace xmlns:c="'+chartNs+'" xmlns:a="'+drawNs+'"><c:lang val="fa-IR"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="fa-IR" sz="1300" b="1"><a:latin typeface="Tahoma"/><a:cs typeface="Tahoma"/></a:rPr><a:t>'+xml(title)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>'+
      '<c:plotArea><c:layout/>'+content+'</c:plotArea>'+
      (pie?'<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>':'')+
      '<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
  }

  function drawCharts() {
    const coordinate=(which,column,r)=>'<xdr:'+which+'><xdr:col>'+column+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+r+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:'+which+'>';
    return XML+'<xdr:wsDr xmlns:xdr="'+drawSheetNs+'" xmlns:a="'+drawNs+'">'+[0,7].map((start,i)=>
      '<xdr:twoCellAnchor editAs="oneCell">'+coordinate('from',start,6)+coordinate('to',start+7,23)+
      '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+(i+1)+'" name="Chart '+(i+1)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>'+
      '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+chartNs+'"><c:chart xmlns:c="'+chartNs+'" xmlns:r="'+officeRel+'" r:id="rId'+(i+1)+'"/></a:graphicData></a:graphic></xdr:graphicFrame>'+
      '<xdr:clientData/></xdr:twoCellAnchor>').join('')+'</xdr:wsDr>';
  }

  function makeEntries({companies,cities,provinces,settings}) {
    const names = ['داشبورد','شرکت‌های منتخب','گزارش شهرها','سهمیهٔ استان‌ها','دادهٔ نمودار'];
    const entries = new Map();
    const add=(path,content)=>entries.set(path,content);
    const total = companies.length;
    const base = companies.filter(c=>c.base).length;
    const sales = companies.reduce((sum,c)=>sum+c.sales,0);
    const knownArea = cities.filter(c=>Number.isFinite(c.area)).length;
    const knownCityPopulation = cities.filter(c=>Number.isFinite(c.population)).length;
    const slices = cities.slice(0,7).map(c=>[c.label,c.count]);
    const remainder = total-slices.reduce((sum,c)=>sum+c[1],0);
    if (remainder) slices.push(['سایر شهرها',remainder]);
    const bars = cities.slice(0,10).map(c=>[c.label,c.count]);

    const dashboard = [
      row(1,['تکنو بروکر | گزارش انتخاب هوشمند'],[styles.title],34),
      row(2,['خروجی بانک هدایت · '+fa.format(settings.target)+' انتخاب درخواستی · وزن جمعیت '+fa.format(settings.population)+' و مساحت '+fa.format(settings.area)], [styles.subtitle],26),
      row(4,['شرکت منتخب','','','شهر منتخب','','','فروش ماهانه (دستگاه)','','','پایه / تکمیلی'],[styles.kpiLabel,0,0,styles.kpiLabel,0,0,styles.kpiLabel,0,0,styles.kpiLabel],24),
      row(5,[total,'','',cities.length,'','',sales,'','',fa.format(base)+' پایه · '+fa.format(total-base)+' تکمیلی'],[styles.kpi,0,0,styles.kpi,0,0,styles.kpi,0,0,styles.kpi],32),
      row(25,['پوشش آمار شهری: جمعیت '+fa.format(knownCityPopulation)+' از '+fa.format(cities.length)+' شهر و مساحت '+fa.format(knownArea)+' از '+fa.format(cities.length)+' شهر. خانهٔ خالی یعنی مقدار شهری قابل تطبیق در منابع یا فایل ورودی موجود نیست.'],[styles.note],31),
      row(26,['جمعیت استان: برآورد ۲۰۲۳. جمعیت شهر: سرشماری ۱۳۹۵ یا فایل ورودی. مساحت شهر به کیلومتر مربع است.'],[styles.note],24),
      row(27,['پژوهش طراحی قلمرو فروش'],[styles.link],22),
      row(28,['منبع آمار جمعیت و مساحت استان‌ها و جمعیت شهرها'],[styles.link],22),
      row(29,['مساحت برخی شهرها از ویکی‌داده و مرز اداری نقشهٔ آزاد است.'],[styles.note],24),
      row(30,['اعتبار داده: مشارکت‌کنندگان نقشهٔ آزاد'],[styles.link],22)
    ];
    add('xl/worksheets/sheet1.xml',worksheet({rows:dashboard,widths:Array(14).fill(10),lastRow:30,lastCol:'N',
      merge:['A1:N1','A2:N2','A4:C4','D4:F4','G4:I4','J4:N4','A5:C5','D5:F5','G5:I5','J5:N5','A25:N25','A26:N26','A27:N27','A28:N28','A29:N29','A30:N30'],
      drawing:true,links:[['A27','rId2'],['A28','rId3'],['A30','rId4']]}));
    add('xl/worksheets/_rels/sheet1.xml.rels',relationships([
      {id:'rId1',type:'drawing',target:'../drawings/drawing1.xml'},
      {id:'rId2',type:'hyperlink',target:'https://doi.org/10.1287/mksc.1050.0133',external:true},
      {id:'rId3',type:'hyperlink',target:'https://www.citypopulation.de/en/iran/cities/',external:true},
      {id:'rId4',type:'hyperlink',target:'https://www.openstreetmap.org/copyright',external:true}
    ]));

    function addTable(sheet,id,title,subtitle,headers,data,formats,widths,freeze) {
      const lastRow=4+data.length;
      const lastCol=col(headers.length-1);
      const rows = [row(1,[title],[styles.title],33),row(2,[subtitle],[styles.subtitle],28),
        row(4,headers,headers.map(()=>styles.header),35),...data.map((r,i)=>row(i+5,r,formats))];
      add('xl/worksheets/sheet'+sheet+'.xml',worksheet({rows,widths,lastRow,lastCol,freeze,
        merge:['A1:'+lastCol+'1','A2:'+lastCol+'2'],table:true}));
      add('xl/worksheets/_rels/sheet'+sheet+'.xml.rels',relationships([{id:'rId1',type:'table',target:'../tables/table'+id+'.xml'}]));
      add('xl/tables/table'+id+'.xml',tableXml(id,'TechnoBrokerTable'+id,headers,lastRow));
    }

    addTable(2,1,'شرکت‌های منتخب | از بیشترین فروش به کمترین','شماره تماس به صورت متن نگه داشته شده است. خانه‌های خالی آمار شهر نیازمند دادهٔ معتبر در سطح شهر هستند.',
      ['نام شرکت','شماره تماس','نام مدیرعامل','شهر','استان','فروش ماهانه (دستگاه)','جمعیت استان','جمعیت شهر','مساحت شهر (کیلومتر مربع)','نوع انتخاب','منبع جمعیت شهر','منبع مساحت شهر'],
      companies.map(c=>[c.company,c.phone,c.ceo,c.city,c.province,c.sales,c.provincePopulation,c.cityPopulation,c.cityArea,c.base ? 'پایه' : 'تکمیلی',c.cityPopulationSource,c.cityAreaSource]),
      [0,styles.phone,0,0,0,4,4,4,5,0,0,0],[35,24,27,19,24,20,19,17,22,17,35,36],2);
    addTable(3,2,'گزارش شهرها | از بیشترین تعداد شرکت به کمترین','سهم هر شهر، تعداد منتخب‌های آن شهر تقسیم بر کل شرکت‌های منتخب است.',
      ['شهر','استان','پایه','تکمیلی','تعداد منتخب','سهم از کل','فروش ماهانه (دستگاه)','جمعیت شهر','مساحت شهر (کیلومتر مربع)'],
      cities.map(c=>[c.city,c.province,c.base,c.extra,c.count,c.count/total,c.sales,c.population,c.area]),
      [0,0,4,4,4,6,4,4,5],[22,27,15,15,17,17,21,17,22],2);
    addTable(4,3,'سهمیه و انتخاب مراکز استان‌ها','آمار جمعیت استان برآورد ۲۰۲۳ است. سهمیهٔ اولیه و تعداد نهایی با ظرفیت شرکت‌های واجد شرایط تطبیق داده شده‌اند.',
      ['استان','مرکز استان','جمعیت استان','مساحت استان (کیلومتر مربع)','سهمیهٔ اولیهٔ تکمیلی','منتخب تکمیلی','کل منتخب مرکز'],
      provinces.map(p=>[p.name,p.capital,p.population,p.area,p.target,p.extra,p.total]),[0,0,4,5,5,4,4],
      [26,23,20,25,24,20,20],2);
    const chartData = [row(1,['شهر','تعداد','شهر','تعداد'],[3,3,3,3])];
    for (let i=0;i<Math.max(slices.length,bars.length);i++) chartData.push(row(i+2,[...(slices[i] ?? ['','']),...(bars[i] ?? ['',''])]));
    add('xl/worksheets/sheet5.xml',worksheet({rows:chartData,widths:[20,15,20,15],lastRow:chartData.length,lastCol:'D'}));
    add('xl/drawings/drawing1.xml',drawCharts());
    add('xl/drawings/_rels/drawing1.xml.rels',relationships([
      {id:'rId1',type:'chart',target:'../charts/chart1.xml'},{id:'rId2',type:'chart',target:'../charts/chart2.xml'}
    ]));
    add('xl/charts/chart1.xml',chartXml('pie','درصد منتخب‌ها بر اساس شهر',slices,0,names[4]));
    add('xl/charts/chart2.xml',chartXml('bar','تعداد شرکت در شهرهای برتر',bars,2,names[4]));
    add('xl/workbook.xml',XML+'<workbook xmlns="'+main+'" xmlns:r="'+officeRel+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+
      names.map((name,i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'"'+(i===4?' state="hidden"':'')+' r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
    add('xl/_rels/workbook.xml.rels',relationships([
      ...names.map((_,i)=>({id:'rId'+(i+1),type:'worksheet',target:'worksheets/sheet'+(i+1)+'.xml'})),
      {id:'rId6',type:'styles',target:'styles.xml'}
    ]));
    add('_rels/.rels',relationships([{id:'rId1',type:'officeDocument',target:'xl/workbook.xml'}]));
    add('xl/styles.xml',stylesXml());
    const overrides = [
      ['xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'],
      ['xl/styles.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml'],
      ...names.map((_,i)=>['xl/worksheets/sheet'+(i+1)+'.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']),
      ...[1,2,3].map(i=>['xl/tables/table'+i+'.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml']),
      ...[1,2].map(i=>['xl/charts/chart'+i+'.xml','application/vnd.openxmlformats-officedocument.drawingml.chart+xml']),
      ['xl/drawings/drawing1.xml','application/vnd.openxmlformats-officedocument.drawing+xml']
    ];
    add('[Content_Types].xml',XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
      overrides.map(([part,type])=>'<Override PartName="/'+part+'" ContentType="'+type+'"/>').join('')+'</Types>');
    return entries;
  }

  function storeZip(entries, encoder) {
    // The local workbook remains available if the existing Excel import library is offline.
    const crcTable = Uint32Array.from({length:256},(_,byte)=>{
      for(let bit=0;bit<8;bit++) byte=(byte>>>1)^((byte&1) ? 0xedb88320 : 0);
      return byte;
    });
    const blocks=[];
    const directory=[];
    let offset=0;
    let centralSize=0;
    for(const [path,content] of entries) {
      const filename=encoder.encode(path);
      const data=encoder.encode(content);
      let crc=0xffffffff;
      for(const byte of data) crc=(crc>>>8)^crcTable[(crc^byte)&255];
      crc=(crc^0xffffffff)>>>0;
      const local=new Uint8Array(30+filename.length);
      const l=new DataView(local.buffer);
      l.setUint32(0,0x04034b50,true);
      l.setUint16(4,20,true);
      l.setUint16(6,0x800,true);
      l.setUint16(12,33,true);
      l.setUint32(14,crc,true);
      l.setUint32(18,data.length,true);
      l.setUint32(22,data.length,true);
      l.setUint16(26,filename.length,true);
      local.set(filename,30);
      const central=new Uint8Array(46+filename.length);
      const c=new DataView(central.buffer);
      c.setUint32(0,0x02014b50,true);
      c.setUint16(4,20,true);
      c.setUint16(6,20,true);
      c.setUint16(8,0x800,true);
      c.setUint16(14,33,true);
      c.setUint32(16,crc,true);
      c.setUint32(20,data.length,true);
      c.setUint32(24,data.length,true);
      c.setUint16(28,filename.length,true);
      c.setUint32(42,offset,true);
      central.set(filename,46);
      blocks.push(local,data);
      directory.push(central);
      offset+=local.length+data.length;
      centralSize+=central.length;
    }
    const end=new Uint8Array(22);
    const e=new DataView(end.buffer);
    e.setUint32(0,0x06054b50,true);
    e.setUint16(8,directory.length,true);
    e.setUint16(10,directory.length,true);
    e.setUint32(12,centralSize,true);
    e.setUint32(16,offset,true);
    const zip=new Uint8Array(offset+centralSize+end.length);
    let cursor=0;
    for (const part of [...blocks,...directory,end]) {
      zip.set(part,cursor);
      cursor+=part.length;
    }
    return zip;
  }

  function create(data) {
    const encoder=new TextEncoder();
    const entries=makeEntries(data);
    const CFB=globalThis.XLSX?.CFB;
    if (!CFB) return storeZip(entries,encoder);
    const archive=CFB.utils.cfb_new();
    for (const [path,content] of entries) CFB.utils.cfb_add(archive,path,encoder.encode(content));
    return CFB.write(archive,{type:'array',fileType:'zip',compression:true});
  }
  return {create};
})();
