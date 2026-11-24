import { createProduct, adjustStock, setProductActive, updateProduct } from '@/actions/products'
import { getSales } from '@/actions/sales'
import {
  createStaffMember,
  getStaffSettlements,
  registerStaffSettlement,
  setStaffMemberActive,
  updateStaffMember,
} from '@/actions/staff'
import { getStockMovements } from '@/actions/stock'
import { removeUploadedImage, uploadProductImage, type UploadResult } from '@/lib/upload-image'

/**
 * Acciones del inventario. Por defecto: las server actions reales y la subida a Storage.
 * El modo demostración (solo desarrollo) inyecta versiones en memoria.
 */
export type InventoryActions = {
  createProduct: typeof createProduct
  updateProduct: typeof updateProduct
  setProductActive: typeof setProductActive
  adjustStock: typeof adjustStock
  getStockMovements: typeof getStockMovements
  uploadImage: (productId: string, blob: Blob) => Promise<UploadResult>
  removeUploadedImage: (path: string) => Promise<void>
}

export const realInventoryActions: InventoryActions = {
  createProduct,
  updateProduct,
  setProductActive,
  adjustStock,
  getStockMovements,
  uploadImage: uploadProductImage,
  removeUploadedImage,
}

/** Acciones de la pantalla Personal (solo admin). El modo demostración inyecta versiones en memoria. */
export type StaffActions = {
  createStaffMember: typeof createStaffMember
  updateStaffMember: typeof updateStaffMember
  setStaffMemberActive: typeof setStaffMemberActive
  registerStaffSettlement: typeof registerStaffSettlement
  getStaffSettlements: typeof getStaffSettlements
  getSales: typeof getSales
}

export const realStaffActions: StaffActions = {
  createStaffMember,
  updateStaffMember,
  setStaffMemberActive,
  registerStaffSettlement,
  getStaffSettlements,
  getSales,
}
