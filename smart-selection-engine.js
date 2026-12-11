(() => {
  const nameOrder = new Intl.Collator('fa');

  function phoneIdentity(value) {
    function normalize(part) {
      let digits = part.replace(/\D/g, '');
      if (digits.startsWith('0098') && digits.length === 14) digits = '0' + digits.slice(4);
      else if (digits.startsWith('98') && digits.length === 12) digits = '0' + digits.slice(2);
      else if (digits.length === 10) digits = '0' + digits;
      return /^0[1-9]\d{9}$/.test(digits) ? digits : '';
    }
    return value.split(/[,،;؛|/\r\n]+/u).flatMap(part => {
      const pieces = part.split(/[-–—]/u).map(normalize);
      return pieces.length > 1 && pieces.every(Boolean) ? pieces : [normalize(part)];
    }).filter(Boolean);
  }

  function prepare(input) {
    const provinces = new Map(input.provinces.map(p => [p.key, p]));
    const cityMap = new Map();
    const parents = [];
    const identities = new Map();
    const entries = [];
    function find(index) {
      while (parents[index] !== index) {
        parents[index] = parents[parents[index]];
        index = parents[index];
      }
      return index;
    }

    for (const row of input.rows) {
      const region = row.provinceKey + '|' + row.cityKey;
      let city = cityMap.get(region);
      if (!city) {
        const province = provinces.get(row.provinceKey) ?? {name:row.province, population:0, area:0, key:row.provinceKey};
        city = {name:row.city, province, capital:row.capital, index:cityMap.size, rows:[]};
        cityMap.set(region, city);
      }
      const index = entries.length;
      const candidate = {id:row.id, name:row.name, sales:Math.max(0,row.sales), city};
      entries.push(candidate);
      city.rows.push(candidate);
      parents.push(index);
      const tokens = ['name:' + row.nameKey, ...phoneIdentity(row.phone).map(phone => 'phone:' + phone)];
      for (const token of tokens) {
        if (identities.has(token)) parents[find(index)] = find(identities.get(token));
        else identities.set(token, index);
      }
    }

    entries.forEach((entry,index) => { entry.group = find(index); });
    return {cities:[...cityMap.values()],entries,provinces:[...provinces.values()]};
  }

  function makeNetwork(size) {
    const edges = Array.from({length:size},()=>[]);
    function connect(from,to,capacity) {
      const forward = {to,rev:edges[to].length,capacity};
      const reverse = {to:from,rev:edges[from].length,capacity:0};
      edges[from].push(forward);
      edges[to].push(reverse);
      return forward;
    }
    function flow(source,sink,limit) {
      let total = 0;
      while (total < limit) {
        const level = Array(size).fill(-1);
        const queue = [source];
        level[source] = 0;
        for (const vertex of queue) {
          for (const e of edges[vertex]) {
            if (e.capacity && level[e.to] < 0) {
              level[e.to] = level[vertex] + 1;
              queue.push(e.to);
            }
          }
        }
        if (level[sink] < 0) break;
        const next = Array(size).fill(0);
        function send(vertex, amount) {
          if (vertex === sink) return amount;
          for (; next[vertex] < edges[vertex].length; next[vertex]++) {
            const edge = edges[vertex][next[vertex]];
            if (!edge.capacity || level[edge.to] !== level[vertex] + 1) continue;
            const delivered = send(edge.to,Math.min(amount,edge.capacity));
            if (delivered) {
              edge.capacity -= delivered;
              edges[edge.to][edge.rev].capacity += delivered;
              return delivered;
            }
          }
          return 0;
        }
        for (let pushed; total < limit && (pushed=send(source,limit-total));) total += pushed;
      }
      return total;
    }
    return {connect,flow,used:edge=>edges[edge.to][edge.rev].capacity};
  }

  function makeCostNetwork(size) {
    const edges = Array.from({length:size},()=>[]);
    function connect(from,to,capacity,cost=0) {
      const forward = {to,rev:edges[to].length,capacity,cost};
      edges[from].push(forward);
      edges[to].push({to:from,rev:edges[from].length-1,capacity:0,cost:-cost});
      return forward;
    }
    function minCost(source,sink,target) {
      const potential = new Float64Array(size);
      let totalCost = 0;
      for (let sent=0; sent<target; sent++) {
        const dist = new Float64Array(size).fill(Infinity);
        const previous = new Int32Array(size).fill(-1);
        const previousEdge = new Int32Array(size).fill(-1);
        const queue = [];
        function push(vertex,cost) {
          let i=queue.length;
          queue.push(null);
          while (i>0) {
            const parent=(i-1)>>1;
            if (queue[parent].cost<=cost) break;
            queue[i]=queue[parent];
            i=parent;
          }
          queue[i]={vertex,cost};
        }
        function pop() {
          const first=queue[0];
          const last=queue.pop();
          if (!queue.length) return first;
          let i=0;
          while (2*i+1<queue.length) {
            let child=2*i+1;
            if (child+1<queue.length && queue[child+1].cost<queue[child].cost) child++;
            if (last.cost<=queue[child].cost) break;
            queue[i]=queue[child];
            i=child;
          }
          queue[i]=last;
          return first;
        }
        dist[source]=0;
        push(source,0);
        while (queue.length) {
          const {vertex,cost}=pop();
          if (cost!==dist[vertex]) continue;
          for (let i=0;i<edges[vertex].length;i++) {
            const e=edges[vertex][i];
            if (!e.capacity) continue;
            const distance=cost+e.cost+potential[vertex]-potential[e.to];
            if (distance>=dist[e.to]) continue;
            dist[e.to]=distance;
            previous[e.to]=vertex;
            previousEdge[e.to]=i;
            push(e.to,distance);
          }
        }
        if (previous[sink]===-1) throw new Error('Requested flow is infeasible');
        for (let i=0;i<size;i++) if (Number.isFinite(dist[i])) potential[i]+=dist[i];
        for (let v=sink;v!==source;v=previous[v]) {
          const e=edges[previous[v]][previousEdge[v]];
          e.capacity--;
          edges[v][e.rev].capacity++;
          totalCost+=e.cost;
        }
      }
      return totalCost;
    }
    return {connect,minCost,used:edge=>edges[edge.to][edge.rev].capacity};
  }

  function idealQuotas(capitals,limits,requested,marketWeight) {
    const quota = new Map(capitals.map(c=>[c.index,0]));
    let active = capitals.filter(c=>limits.get(c.index)>0);
    let remaining=requested;
    while (remaining>1e-8 && active.length) {
      const weight=active.reduce((sum,c)=>sum+marketWeight(c.province),0);
      const allocated=active.map(c=>({city:c,share:remaining*marketWeight(c.province)/weight}));
      const full = allocated.filter(({city,share})=>share>=limits.get(city.index));
      if (!full.length) {
        for (const {city,share} of allocated) quota.set(city.index,share);
        break;
      }
      const remove=new Set();
      for (const {city} of full) {
        const limit=limits.get(city.index);
        quota.set(city.index,limit);
        remaining-=limit;
        remove.add(city.index);
      }
      active=active.filter(city=>!remove.has(city.index));
    }
    return quota;
  }

  function choose(bank, {target,population,area,sales,concentration,capPercent,mode,dedupe}) {
    const {cities,entries,provinces} = bank;
    if (!entries.length) return {rows:[],first:0,cap:0,recommendedCap:0,targets:[]};
    const populationTotal = provinces.reduce((sum,p)=>sum+p.population,0);
    const areaTotal = provinces.reduce((sum,p)=>sum+p.area,0);
    const salesMax = entries.reduce((max,row)=>Math.max(max,row.sales),1);
    const identity = row => dedupe ? row.group : row.id;
    const popExponent = population + area ? population/(population+area) : 0.5;
    const areaExponent = 1-popExponent;
    const marketWeight = p => (p.population/populationTotal)**popExponent * (p.area/areaTotal)**areaExponent;
    const ranking = row => marketWeight(row.city.province) + sales*row.sales/salesMax;
    const compare = (a,b) => ranking(b)-ranking(a) || nameOrder.compare(a.name,b.name) || a.id-b.id;
    const candidates = [...entries].sort(compare);
    const identities = new Map([...new Set(candidates.map(identity))].map((id,i)=>[id,i]));
    const cityOffset = identities.size;
    const baseOutlet = cityOffset + cities.length;
    const extraOutlet = baseOutlet + 1;
    const source = extraOutlet + 1;
    const sink = source + 1;
    const capitals = cities.filter(city=>city.capital).sort((a,b)=>marketWeight(b.province)-marketWeight(a.province) || b.province.population-a.province.population);
    const cityCapacity = new Map(capitals.map(c=>[c.index,new Set(c.rows.map(identity)).size-1]));

    // Use joint matching so an identity can switch cities while the number of
    // covered cities stays fixed. The extra outlet serves provincial capitals only.
    function run(limits, extraTarget) {
      const network = makeNetwork(sink+1);
      const cityKeys = new Set();
      for (const vertex of identities.values()) network.connect(source,vertex,1);
      for (const row of candidates) {
        const origin = identities.get(identity(row));
        const cityVertex = cityOffset+row.city.index;
        const key = origin + '|' + cityVertex;
        if (cityKeys.has(key)) continue;
        cityKeys.add(key);
        network.connect(origin,cityVertex,1);
      }
      cities.forEach(city=>network.connect(cityOffset+city.index,baseOutlet,1));
      network.connect(baseOutlet,sink,target);
      const extraGate = network.connect(extraOutlet,sink,0);
      const first=network.flow(source,sink,target);
      for (const city of capitals) network.connect(cityOffset+city.index,extraOutlet,limits.get(city.index) ?? 0);
      extraGate.capacity=Math.min(target-first,extraTarget);
      const extra=network.flow(source,sink,extraGate.capacity);
      return {first,extra};
    }

    function optimize(limits,first,extra,cap) {
      const quota=idealQuotas(capitals,limits,extra,marketWeight);
      const network=makeCostNetwork(sink+1);
      const connections=[];
      const cityKeys=new Set();
      const scale=100000;
      const slotScale=Math.max(1,cap-1);
      for (const vertex of identities.values()) network.connect(source,vertex,1);
      for (const row of candidates) {
        const start=identities.get(identity(row));
        const end=cityOffset+row.city.index;
        const key=start+'|'+end;
        if (cityKeys.has(key)) continue;
        cityKeys.add(key);
        const salesCost=scale*sales/100*(1-row.sales/salesMax);
        connections.push({row,edge:network.connect(start,end,1,Math.round(salesCost))});
      }
      for (const city of cities) {
        network.connect(cityOffset+city.index,baseOutlet,1);
        const capacity=limits.get(city.index) ?? 0;
        const desired=quota.get(city.index) ?? 0;
        for (let slot=1;slot<=capacity;slot++) {
          const quotaCost=1+(slot-0.5-desired)/slotScale;
          const concentrationCost=concentration/100*slot/slotScale;
          const cost=Math.round(scale*(quotaCost+concentrationCost));
          network.connect(cityOffset+city.index,extraOutlet,1,cost);
        }
      }
      network.connect(baseOutlet,sink,first);
      network.connect(extraOutlet,sink,extra);
      const objectiveCost=network.minCost(source,sink,first+extra);
      return {network,connections,objectiveCost,quota};
    }

    const noExtras = new Map();
    const base = run(noExtras,0);
    function collect(runResult,cap,recommendedCap=0) {
      const cityRows = new Map();
      for (const {row,edge} of runResult.connections) {
        if (!runResult.network.used(edge)) continue;
        if (!cityRows.has(row.city.index)) cityRows.set(row.city.index,[]);
        cityRows.get(row.city.index).push(row);
      }
      const representatives = [];
      const extras = [];
      for (const rows of cityRows.values()) {
        rows.sort(compare);
        representatives.push(rows[0]);
        extras.push(...rows.slice(1));
      }
      representatives.sort(compare);
      extras.sort(compare);
      return {
        rows:[...representatives,...extras].map(row => ({id:row.id, city:row.city.index, group:row.group})),
        first:representatives.length, cap, recommendedCap, objectiveCost:runResult.objectiveCost,
        targets:runResult.quota ? [...runResult.quota] : []
      };
    }
    if (mode === 'one-per-city' || base.first >= target) return collect(optimize(noExtras,base.first,0,1),1);

    const requestedExtra = target-base.first;
    const cap=Math.max(1,Math.floor(target*capPercent/100));
    const limitsFor = limit => new Map(capitals.map(city=>[city.index,Math.min(limit-1,cityCapacity.get(city.index))]));
    const limits=limitsFor(cap);
    const available = run(limits,requestedExtra).extra;
    let recommendedCap=0;
    if (available < requestedExtra && run(cityCapacity,requestedExtra).extra === requestedExtra) {
      let low=cap+1, high=Math.max(...cityCapacity.values())+1;
      while (low < high) {
        const mid=Math.floor((low+high)/2);
        if (run(limitsFor(mid),requestedExtra).extra >= requestedExtra) high=mid;
        else low=mid+1;
      }
      recommendedCap=low;
    }
    const optimized=optimize(limits,base.first,available,cap);
    return collect(optimized,cap,recommendedCap);
  }


  function solve(input, settings) {
    const bank = prepare(input);
    const result = choose(bank, settings);
    return {...result, cityCount:bank.cities.length, cities:bank.cities.map(({name,province,capital})=>({name,province,capital})), qualified:bank.entries.length};
  }

  globalThis.smartSelectionEngine = {solve};
  if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
    globalThis.onmessage = ({data}) => {
      try { globalThis.postMessage({id:data.id,result:solve(data.input,data.settings)}); }
      catch (error) { globalThis.postMessage({id:data.id,error:error.message}); }
    };
  }
})();
