const fs = require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const [task,...args]=process.argv.slice(2);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function fromReport(p) {
  const report=read(p), out=[];
  function walk(s,names) {
    const here=[...names,s.title];
    for(const spec of s.specs || []) for(const test of spec.tests) {
      const identity=[test.projectName,spec.file,...here,spec.title,spec.line,spec.column];
      out.push(JSON.stringify(identity));
    }
    for(const child of s.suites||[])walk(child,here);
  }
  assert.deepEqual(report.errors??[],[]);
  for(const suite of report.suites)walk(suite,[]);
  assert.equal(new Set(out).size,out.length);
  assert.ok(out.length);
  return out.sort();
}
if(task==='extract') {
  const result=fromReport(args[0]);fs.writeFileSync(args[1],JSON.stringify(result));
  console.log('Przypadki',result.length,path.basename(args[1]));
} else if(task==='compare') {
  const [dir,engine,n]=args;
  const expected=read(path.join(dir,'pelny-'+engine+'.json')), entries=[];
  for(let i=1;i<=Number(n);i++) entries.push(...read(path.join(dir,engine+'-'+i+'.json')));
  assert.equal(new Set(entries).size,entries.length);
  assert.deepEqual(entries.sort(),expected);
  console.log(engine,entries.length,'zgodnych przypadków w',n,'odłamkach.');
} else throw Error('Nieznana czynność');
