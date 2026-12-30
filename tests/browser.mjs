import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {chromium,firefox,webkit} from 'playwright'
import {fileURLToPath} from 'node:url'
const browsers={chromium,firefox,webkit}
for(const name of process.argv.slice(2)){
  const browser=await browsers[name].launch({headless:true,
    executablePath:name==='chromium'?process.env.CHROMIUM_PATH:undefined})
  try{
    const page=await browser.newPage()
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    // Give Blob workers a non-opaque origin even on WebKit. Serve
    // the committed HTML from memory. Block other HTTP(S) requests,
    // leaving local blob: worker URLs alone on WebKit.
    const url='https://studio.test/index.html'
    await page.route(/^https?:/,route=>route.request().url()===url
      ? route.fulfill({contentType:'text/html; charset=utf-8',body:readFileSync(new URL('../docs/index.html',import.meta.url))})
      : route.abort())
    page.on('console',msg=>{if(msg.type()==='error')console.error(name,msg.text().slice(0,250))})
    await page.goto(url)
    async function ready(){
      await page.waitForFunction(()=>!document.getElementById('save').hidden ||
        document.getElementById('status').textContent==='Conversion failed')
      assert.equal(await page.locator('#save').isVisible(),true,await page.locator('#preview').textContent())
    }
    await ready()
    const file=page.locator('#file')
    const output=page.locator('#preview')
    await file.setInputFiles(fileURLToPath(new URL('./pdf/handmade-mixed.pdf',import.meta.url)))
    await ready()
    assert.match(await output.textContent(),/first page/)
    await page.locator('#rtl').selectOption('visual-rtl')
    await ready()
    assert.match(await output.textContent(),/first page/)
    await file.setInputFiles({name:'rtl.rtf',mimeType:'application/rtf',
      buffer:Buffer.from(String.raw`{\rtf1\ansi\ansicpg1255\rtlpar \'f9\'ec\'e5\'ed}`)})
    await ready()
    assert.equal((await output.textContent()).trim(),'שלום')
    assert.deepEqual(errors,[])
    console.log(name,'offline PDF and Hebrew RTF passed')
  } finally { await browser.close() }
}
