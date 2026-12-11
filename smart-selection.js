const smartSelection = (() => {
  // City Population: September 2023 projected provincial populations and land area.
  // https://www.citypopulation.de/en/iran/cities/
  const provinceStatistics = [
    ["تهران",14437000,13692],
    ["خراسان رضوی",7167000,118851],
    ["اصفهان",5480000,107018],
    ["فارس",5171000,122608],
    ["خوزستان",5074000,64055],
    ["آذربایجان شرقی",4140000,45651],
    ["آذربایجان غربی",3553000,37411],
    ["کرمان",3462000,180726],
    ["مازندران",3462000,23842],
    ["سیستان و بلوچستان",3246000,181785],
    ["البرز",3050000,5122],
    ["گیلان",2594000,14042],
    ["هرمزگان",2060000,70697],
    ["گلستان",2043000,20367],
    ["کرمانشاه",2026000,25009],
    ["لرستان",1823000,28294],
    ["همدان",1801000,19368],
    ["کردستان",1723000,29137],
    ["مرکزی",1507000,29127],
    ["قم",1471000,11526],
    ["قزوین",1377000,15567],
    ["اردبیل",1328000,17800],
    ["بوشهر",1310000,22743],
    ["یزد",1302000,73477],
    ["زنجان",1137000,21773],
    ["چهارمحال و بختیاری",1014000,16328],
    ["خراسان شمالی",917000,28434],
    ["خراسان جنوبی",859000,151193],
    ["سمنان",809000,97491],
    ["کهگیلویه و بویراحمد",781000,15504],
    ["ایلام",614000,20133]
  ];
  const palette = ['#0a6cc4','#12a594','#7c5cdb','#f59e0b','#e5566d','#1b96b0','#d3deec'];
  const percent = new Intl.NumberFormat('fa-IR', {style:'percent', maximumFractionDigits:1});
  const decimals = new Intl.NumberFormat('fa-IR', {maximumFractionDigits:1});
  const nameOrder = new Intl.Collator('fa');
  const chartPageSize = 6;
  const companyPageSize = 40;

  function mount({geography, format, ascii, searchKey, downloadCsv}) {
    const root = document.getElementById('smart-selection');
    const get = name => root.querySelector('#smart-' + name);
    const provinces = provinceStatistics.map(([name,population,area]) =>
      ({name, population, area, key:geography.key(name), capital:geography.capitalFor(name)}));
    const ranges = ['population','area','sales','concentration','cap'];
    const target = get('target');
    const targetRange = get('target-range');
    const mode = get('mode');
    const dedupe = get('dedupe');
    const resultPanel = get('results');
    const status = get('status');
    let active = false;
    let input = {provinces,rows:[]};
    let records = [];
    let current = null;
    let chartPage = 0;
    let companyPage = 0;
    let revision = 0;
    let renderedRevision = -1;
    let busy = false;
    let timer;
    let worker;
    let workerUnavailable = false;
    let job = null;

    function setStatus(message, warning = false) {
      status.textContent = message;
      status.hidden = !message;
      status.dataset.warning = String(warning);
    }

    function setExports(enabled) {
      for (const id of ['export','report-export','workbook']) get(id).disabled = !enabled;
    }

    function values() {
      return {
        target:target.valueAsNumber, population:+get('population').value, area:+get('area').value,
        sales:+get('sales').value, concentration:+get('concentration').value, capPercent:+get('cap').value,
        mode:mode.value, dedupe:dedupe.checked
      };
    }

    function updateControls() {
      const currentTarget = target.valueAsNumber;
      const max = Math.max(500, input.rows.length, Number.isSafeInteger(currentTarget) ? currentTarget : 0);
      targetRange.max = max;
      if (Number.isSafeInteger(currentTarget) && currentTarget > 0) targetRange.value = currentTarget;
      get('target-max').textContent = format(max);
      get('target-value').textContent = Number.isSafeInteger(currentTarget) && currentTarget > 0 ? format(currentTarget) : '—';
      for (const name of ranges) {
        const inputRange = get(name);
        get(name + '-value').textContent = format(inputRange.value) + (name === 'cap' ? '٪' : '');
        inputRange.closest('.smart-gauge').hidden = mode.value === 'one-per-city' && name !== 'sales';
      }
      for (const field of [targetRange,...ranges.map(get)]) {
        const position = (Number(field.value)-Number(field.min))/(Number(field.max)-Number(field.min))*100;
        field.style.setProperty('--progress', position + '%');
      }
    }

    function showEmpty() {
      const imported = records.length > 0;
      get('empty-title').textContent = imported ? 'شرکت واجد شرایط پیدا نشد' : 'بانک شرکت‌ها را وارد کنید';
      get('empty-text').textContent = imported
        ? 'برای ورود به سناریو، رکوردها باید نام شرکت، شهر و استان داشته باشند.'
        : 'فایل Excel یا CSV را بارگذاری کنید تا سهمیهٔ استان‌ها و فهرست شرکت‌ها محاسبه شود.';
      get('empty').hidden = false;
      resultPanel.hidden = true;
      setStatus('');
      setExports(false);
    }

    function load(bank, locations) {
      records = bank;
      input = {
        provinces,
        rows:bank.flatMap((row,id)=>{
          const place = locations.get(row);
          const nameKey = geography.key(row.company);
          if (!place?.province || !place.city || !nameKey || ['نامشخص','بدوننام','ندارد','-','—'].includes(nameKey)) return [];
          const capital = geography.capitalFor(place.province);
          return [{
            id, name:row.company, nameKey, phone:ascii(row.phone), sales:row.sales,
            province:place.province, city:place.city, provinceKey:geography.key(place.province),
            cityKey:geography.key(place.city), capital:!!capital && geography.key(capital) === geography.key(place.city)
          }];
        })
      };
      current = null;
      resultPanel.hidden = true;
      get('search').value = '';
      schedule();
    }

    function localSolve(request) {
      setTimeout(()=>{
        try { finish(request.id,globalThis.smartSelectionEngine.solve(request.input,request.settings)); }
        catch (error) { finish(request.id,null,error.message); }
      },0);
    }

    function finish(id, result, error) {
      if (job?.id !== id) return;
      job = null;
      busy = false;
      if (id !== revision || !active) {
        run();
        return;
      }
      renderedRevision = id;
      resultPanel.removeAttribute('aria-busy');
      if (error) {
        current = null;
        resultPanel.hidden = true;
        setExports(false);
        setStatus('محاسبه انجام نشد. تنظیمات را تغییر دهید تا دوباره اجرا شود.',true);
        return;
      }
      renderResult(result);
    }

    function run() {
      if (!active || busy || renderedRevision === revision || !input.rows.length) return;
      const settings = values();
      if (!Number.isSafeInteger(settings.target) || settings.target < 1) return;
      const request = {id:revision,input,settings};
      job = request;
      busy = true;
      if (!workerUnavailable && typeof Worker !== 'undefined') {
        try {
          if (!worker) {
            worker = new Worker('./smart-selection-engine.js?v=27');
            worker.onmessage = ({data})=>finish(data.id,data.result,data.error);
            worker.onerror = event=>{
              event.preventDefault();
              worker.terminate();
              worker = null;
              workerUnavailable = true;
              if (job) localSolve(job);
            };
          }
          worker.postMessage(request);
          return;
        } catch {
          workerUnavailable = true;
          worker?.terminate();
          worker = null;
        }
      }
      localSolve(request);
    }

    function schedule() {
      revision++;
      clearTimeout(timer);
      if (!active) return;
      updateControls();
      if (!input.rows.length) {
        showEmpty();
        return;
      }
      get('empty').hidden = true;
      const count = target.valueAsNumber;
      const valid = Number.isSafeInteger(count) && count > 0;
      target.setAttribute('aria-invalid', String(!valid));
      setExports(false);
      if (!valid) {
        resultPanel.removeAttribute('aria-busy');
        setStatus('تعداد درخواستی باید یک عدد صحیح بزرگ‌تر از صفر باشد.',true);
        return;
      }
      resultPanel.setAttribute('aria-busy','true');
      setStatus('در حال محاسبهٔ سهمیه‌ها و انتخاب شرکت‌ها…');
      timer = setTimeout(run,85);
    }

    function setActive(next) {
      if (next === active) return;
      active = next;
      if (!active) {
        clearTimeout(timer);
        renderedRevision = -1;
        return;
      }
      schedule();
    }

    function appendCells(body, values) {
      const tr = body.insertRow();
      for (const value of values) tr.insertCell().textContent = value;
      return tr;
    }

    function renderResult(result) {
      const settings = values();
      const byCity = new Map();
      const results = result.rows.map((row,index)=>{
        const city = result.cities[row.city];
        const entry = {...records[row.id], city:city.name, province:city.province.name, base:index<result.first};
        const summary = byCity.get(row.city) ?? {city:city.name,province:city.province.name,base:0,extra:0,count:0};
        summary.count++;
        if (entry.base) summary.base++;
        else summary.extra++;
        byCity.set(row.city,summary);
        return entry;
      });
      const distribution = [...byCity.values()].sort((a,b)=>b.count-a.count || nameOrder.compare(a.city,b.city) || nameOrder.compare(a.province,b.province));
      current = {results,distribution,result,byCity,settings};
      chartPage = 0;
      companyPage = 0;
      resultPanel.hidden = false;
      setExports(results.length > 0);
      get('total').textContent = format(results.length);
      get('total-note').textContent = format(result.first) + ' پایه · ' + format(results.length-result.first) + ' تکمیلی';
      get('coverage').textContent = format(distribution.length);
      get('coverage-note').textContent = 'از ' + format(result.cityCount) + ' شهر دارای شرکت';
      get('total-sales').textContent = format(results.reduce((sum,row)=>sum+row.sales,0));
      get('pairs').textContent = format(distribution.reduce((sum,row)=>sum+row.count*(row.count-1)/2,0));
      get('cap-note').textContent = 'سقف هر مرکز: ' + format(result.cap) + ' شرکت';
      const notices = [];
      const missing = Math.min(result.cityCount,settings.target)-result.first;
      if (settings.dedupe && missing > 0) notices.push(format(missing) + ' شهر از پوشش موردنظر کم است چون نام یا شمارهٔ تماس مشترک دارند.');
      if (results.length<settings.target) notices.push(format(settings.target-results.length) + ' شرکت کمتر از تعداد درخواستی.');
      if (result.recommendedCap) notices.push('برای پر شدن فهرست، سقف هر مرکز باید حداقل ' + format(result.recommendedCap) + ' شرکت باشد.');
      if (settings.population+settings.area===0) notices.push('چون وزن جمعیت و مساحت صفر است، هر دو برابر در نظر گرفته شدند.');
      setStatus(notices.join(' '),notices.length > 0);
      renderReport();
      renderProvinces();
      renderCompanies();
    }

    function renderReport() {
      const {results,distribution} = current;
      const visible = distribution.slice(chartPage*chartPageSize,(chartPage+1)*chartPageSize);
      const total = results.length;
      const remainder = total-visible.reduce((sum,row)=>sum+row.count,0);
      const pieRows = remainder ? [...visible,{city:'سایر شهرها',count:remainder}] : visible;
      const pie = get('pie');
      const legend = get('pie-key');
      legend.replaceChildren();
      let offset = 0;
      const stops = pieRows.map((row,index)=>{
        const color = palette[row.province ? index : palette.length-1];
        const start = offset;
        offset += row.count/total*100;
        const item = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.className = 'smart-swatch';
        swatch.style.backgroundColor = color;
        const label = document.createElement('span');
        label.className = 'smart-city-label';
        label.textContent = row.city;
        const share = document.createElement('span');
        share.className = 'smart-share';
        share.textContent = format(row.count) + ' · ' + percent.format(row.count/total);
        item.append(swatch,label,share);
        legend.append(item);
        return color + ' ' + start + '% ' + offset + '%';
      });
      pie.style.background = stops.length ? 'conic-gradient(' + stops.join(',') + ')' : 'var(--line)';
      pie.setAttribute('aria-label', pieRows.map(row=>row.city+' '+percent.format(row.count/total)).join('، ') || '۰ نتیجه');
      const bars = get('bars');
      bars.style.setProperty('--columns',Math.max(1,visible.length));
      bars.replaceChildren();
      for (const [index,row] of visible.entries()) {
        const bar = document.createElement('div');
        bar.className = 'smart-bar';
        bar.setAttribute('role','listitem');
        const plot = document.createElement('div');
        plot.className = 'smart-bar-plot';
        const value = document.createElement('span');
        value.className = 'smart-bar-value';
        value.textContent = format(row.count);
        const fill = document.createElement('span');
        fill.className = 'smart-bar-fill';
        fill.style.height = (row.count/distribution[0].count*110)+'px';
        fill.style.backgroundColor = palette[index];
        const label = document.createElement('span');
        label.className = 'smart-bar-label';
        label.textContent = row.city;
        plot.append(value,fill);
        bar.append(plot,label);
        bars.append(bar);
      }
      get('report-page').textContent = visible.length
        ? format(chartPage*chartPageSize+1)+' تا '+format(chartPage*chartPageSize+visible.length)+' از '+format(distribution.length)+' شهر' : '۰ شهر';
      get('report-prev').disabled = chartPage===0;
      get('report-next').disabled = (chartPage+1)*chartPageSize>=distribution.length;
    }

    function provinceReport() {
      const {result,byCity} = current;
      const targets = new Map(result.targets);
      const capitals = new Map(result.cities.flatMap((city,index)=>city.capital ? [[city.province.key,index]] : []));
      return provinces.map(province=>{
        const index = capitals.get(province.key);
        const selection = byCity.get(index);
        return {...province,target:targets.get(index) ?? 0,extra:selection?.extra ?? 0,total:selection?.count ?? 0};
      });
    }

    function renderProvinces() {
      const body = get('province-rows');
      body.replaceChildren();
      for (const province of provinceReport()) {
        appendCells(body,[province.name,province.capital,format(province.population),format(province.area),
          decimals.format(province.target),format(province.extra),format(province.total)]);
      }
    }

    function cityStats(province,city) {
      const locationKey = value => geography.key(value).replace(/[^\p{L}\p{N}]/gu,'');
      return smartCityStatistics.find(locationKey(province),locationKey(city));
    }

    function workbookData() {
      const {results,distribution,settings} = current;
      const provinceLookup = new Map(provinces.map(p=>[p.key,p]));
      const labels = new Map();
      for (const city of distribution) labels.set(city.city,(labels.get(city.city) ?? 0)+1);
      const enriched = results.map(row=>{
        const stats = cityStats(row.province,row.city);
        const hasPopulation = row.cityPopulation > 0;
        const hasArea = row.cityArea > 0;
        const phone = ascii(row.phone).trim();
        return {...row,phone:/^[1-9]\d{9}$/.test(phone) ? '0'+phone : row.phone,
          provincePopulation:provinceLookup.get(geography.key(row.province))?.population ?? null,
          cityPopulation:hasPopulation ? row.cityPopulation : stats.population ?? null,
          cityArea:hasArea ? row.cityArea : stats.area ?? null,
          cityPopulationSource:hasPopulation ? 'فایل ورودی' : stats.population ? 'سرشماری ۱۳۹۵ · City Population' : '',
          cityAreaSource:hasArea ? 'فایل ورودی' : stats.areaSource ?? ''
        };
      }).sort((a,b)=>b.sales-a.sales || nameOrder.compare(a.company,b.company) || nameOrder.compare(a.city,b.city));
      const key = row => geography.key(row.province)+'|'+geography.key(row.city);
      const summaries = new Map();
      for (const row of enriched) {
        const id=key(row);
        const city=summaries.get(id) ?? {sales:0,population:null,area:null};
        city.sales+=row.sales;
        if (row.cityPopulationSource==='فایل ورودی' || city.population===null) city.population=row.cityPopulation;
        if (row.cityAreaSource==='فایل ورودی' || city.area===null) city.area=row.cityArea;
        summaries.set(id,city);
      }
      const cities = distribution.map(row=>({...row, ...summaries.get(key(row)),
        label:labels.get(row.city)>1 ? row.city+' · '+row.province : row.city}));
      return {companies:enriched,cities,provinces:provinceReport(),settings};
    }

    function renderCompanies() {
      if (!current) return;
      const query = searchKey(get('search').value);
      const results = current.results.filter(row=>!query || searchKey([row.company,row.city,row.province].join(' ')).includes(query));
      const visible = results.slice(companyPage*companyPageSize,(companyPage+1)*companyPageSize);
      const body = get('company-rows');
      body.replaceChildren();
      for (const row of visible) {
        const tr = appendCells(body,[row.company,row.province,row.city,format(row.sales),row.phone || '—',row.base ? 'پایه' : 'تکمیلی']);
        if (row.phone) tr.cells[4].dir = 'ltr';
      }
      if (!visible.length) {
        const td = body.insertRow().insertCell();
        td.colSpan = 6;
        td.className = 'empty';
        td.textContent = 'شرکتی مطابق جست‌وجو پیدا نشد.';
      }
      get('page').textContent = visible.length ? 'صفحه '+format(companyPage+1)+' از '+format(Math.ceil(results.length/companyPageSize)) : '۰ نتیجه';
      get('prev').disabled = companyPage===0;
      get('next').disabled = (companyPage+1)*companyPageSize>=results.length;
    }

    get('import').onclick = () => document.getElementById('fileInput').click();
    target.oninput = schedule;
    targetRange.oninput = () => {
      target.value = targetRange.value;
      schedule();
    };
    for (const name of ranges) get(name).oninput = schedule;
    mode.onchange = schedule;
    dedupe.onchange = schedule;
    get('search').oninput = () => {companyPage = 0;renderCompanies();};
    get('report-prev').onclick = () => {chartPage--;renderReport();};
    get('report-next').onclick = () => {chartPage++;renderReport();};
    get('prev').onclick = () => {companyPage--;renderCompanies();};
    get('next').onclick = () => {companyPage++;renderCompanies();};

    get('workbook').onclick = () => {
      if (!current?.results.length) return;
      try {
        const bytes = technoBrokerWorkbook.create(workbookData());
        const blob = new Blob([bytes], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Techno-Broker-Company-Selection.xlsx';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      } catch {
        setStatus('فایل Excel ساخته نشد. دوباره تلاش کنید یا خروجی CSV را بگیرید.',true);
      }
    };
    get('export').onclick = () => {
      if (!current?.results.length) return;
      const headers = ['نام شرکت','نام مدیرعامل','شماره تماس','استان','شهر','وضعیت تماس','فروش ماهانه (دستگاه)','نوع انتخاب'];
      const rows = current.results.map(r=>[r.company,r.ceo,r.phone,r.province,r.city,r.status,r.sales,r.base ? 'پایه' : 'تکمیلی']);
      downloadCsv([headers,...rows],'tosan-smart-companies.csv');
    };
    get('report-export').onclick = () => {
      if (!current?.results.length) return;
      const headers = ['استان','شهر','انتخاب پایه','انتخاب تکمیلی','تعداد کل','درصد از کل انتخاب‌ها'];
      const rows = current.distribution.map(r=>[r.province,r.city,r.base,r.extra,r.count,Number((r.count/current.results.length*100).toFixed(2))]);
      downloadCsv([headers,...rows],'tosan-smart-city-report.csv');
    };

    return {load,setActive};
  }
  return {mount};
})();
