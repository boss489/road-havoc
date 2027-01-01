// Drive the real race dialog, including production builds without debug hooks.
export const currentCourse=page=>page.locator('.race-course article:not([inert])').getAttribute('data-region');

export async function selectCourse(page,region){
  const target=Number(region);
  const index=Number(await currentCourse(page));
  if(index!==target){
    const step=Math.sign(target-index);
    await page.locator(`.race-course [data-step="${step}"]`).focus();
    for(let i=0;i<Math.abs(target-index);i++)await page.keyboard.press(step>0?'ArrowRight':'ArrowLeft');
  }
  await page.locator(`.race-course article[data-region="${target}"]:not([inert])`).waitFor();
  await page.locator('.race-dialog [data-action=start]:enabled').waitFor();
  await page.locator('.race-course .regions').evaluate(track=>Promise.all(track.getAnimations().map(a=>a.finished)));
}
