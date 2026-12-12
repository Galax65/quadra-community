/** Sistema documentale unificato Quadra (CSS-token + builder + brand condiviso). */
export * from './brand'
export * from './doc-css'
export * from './doc'
export * from './simple-doc'
export * from './html-to-blocks'
export { buildSimpleDocxParts, DOCX_MIME } from './ooxml'
export { buildOdtParts, ODT_MIME, ODT_MIMETYPE_ENTRY } from './odt'
export { htmlACorpoWord, pacchettoWord, stiliQuadra } from './html-docx'
