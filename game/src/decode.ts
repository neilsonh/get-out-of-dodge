export async function decode(file: string, flip: boolean) {
  const reply = await fetch(file)
  if (!reply.ok || !reply.headers.get('content-type')?.startsWith('image/')) throw new Error(`no picture at ${file}`)
  return createImageBitmap(await reply.blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}
