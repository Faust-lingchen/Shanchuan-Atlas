// Exercise the same top-right picker used by keyboard and pointer users.
export async function openExports(page,extra=false){
  if(await page.isHidden("#menu"))await page.click("#save");
  if(extra&&await page.isHidden("#ecoKey"))await page.click("#exportExtra summary");
}
export async function clickExport(page,selector){
  await openExports(page);
  await page.click(selector,{timeout:8000});
}
