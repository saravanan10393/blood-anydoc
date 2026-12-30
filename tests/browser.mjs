import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {chromium,firefox,webkit} from 'playwright'
import {fileURLToPath} from 'node:url'
const browsers={chromium,firefox,webkit}
for(const name of process.argv.slice(2)){
  const browser=await browsers[name].launch({headless:true,
    executablePath:name==='chromium'?process.env.CHROMIUM_PATH:undefined})
  try{
    const page=await browser.newPage({offline:true})
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setContent(readFileSync(new URL('../docs/index.html',import.meta.url),'utf8'))
    const file=page.locator('#file')
    const output=page.locator('#preview')
    await file.setInputFiles(fileURLToPath(new URL('./pdf/handmade-mixed.pdf',import.meta.url)))
    await page.locator('#save').waitFor()
    assert.match(await output.textContent(),/first page/)
    await page.locator('#rtl').selectOption('visual-rtl')
    await page.locator('#save').waitFor()
    assert.match(await output.textContent(),/first page/)
    await file.setInputFiles({name:'rtl.rtf',mimeType:'application/rtf',
      buffer:Buffer.from(String.raw`{\rtf1\ansi\ansicpg1255\rtlpar \'f9\'ec\'e5\'ed}`)})
    await page.locator('#save').waitFor()
    assert.equal((await output.textContent()).trim(),'שלום')
    assert.deepEqual(errors,[])
    console.log(name,'offline PDF and Hebrew RTF passed')
  } finally { await browser.close() }
}
