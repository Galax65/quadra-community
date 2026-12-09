/**
 * Entrata del bundle `vendor/visore-ifc.min.js`: three.js, OrbitControls e
 * web-ifc in un solo script IIFE che espone `globalThis.QuadraVisoreLib`.
 * Lo costruisce `npm run vendor:visore` (scripts/vendor-visore.mjs); Quadra lo
 * carica a runtime dalla cartella vendor/, come le altre librerie (offline).
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { IfcAPI } from 'web-ifc'

export { THREE, OrbitControls, IfcAPI }
