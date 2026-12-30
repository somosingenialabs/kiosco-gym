'use client'

import { useCallback, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import type { CashSession, Product, StaffMember } from '@/types/domain'
import { applyInsufficientStock, cartCount, cartTotal, describeChange } from '@/lib/cart-logic'
import { formatCurrency } from '@/lib/format'
import { createSaleSession, type SaleOutcome } from '@/lib/sale-flow'
import { INITIAL_MODE, itemsWithoutCost, modeReducer, removeItems, staffCartItems } from '@/lib/staff-logic'
import { useCartHydrated, useCartStore } from '@/stores/cart'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { realKioskActions, type KioskActions } from './actions'
import { CashReceipt } from './CashReceipt'
import type { CloseResult } from './CashBreakdown'
import { CartPanel } from './CartPanel'
import { CheckoutDialog } from './CheckoutDialog'
import { ClosedCashScreen } from './ClosedCashScreen'
import { CloseCashScreen } from './CloseCashScreen'
import { KioskHeader } from './KioskHeader'
import { OpenCashScreen } from './OpenCashScreen'
import { ProductGrid } from './ProductGrid'
import { StaffModeBar } from './StaffModeBar'
import { StaffPicker } from './StaffPicker'

type Props = {
  products: Product[]
  cashSession: CashSession | null
  /** Acceso a Admin (solo rol admin) y cierre de sesión; lo arma el servidor. */
  userMenu?: ReactNode
  /** Solo para el modo demostración; en la app real se usan las server actions. */
  actions?: KioskActions
}

export function KioskApp({ products, cashSession, userMenu, actions = realKioskActions }: Props) {
  const router = useRouter()
  const hydrated = useCartHydrated()
  const items = useCartStore((s) => s.items)

  const [screen, setScreen] = useState<'pos' | 'close'>('pos')
  /** Último cierre hecho en esta pantalla y en qué paso quedó: comprobante, kiosco cerrado o apertura. */
  const [lastClose, setLastClose] = useState<CloseResult | null>(null)
  const [afterClose, setAfterClose] = useState<'receipt' | 'closed' | 'open'>('open')
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [warnClose, setWarnClose] = useState(false)
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [notices, setNotices] = useState<string[]>([])
  const [noCashNotice, setNoCashNotice] = useState<string | null>(null)
  const [{ mode, staff }, dispatchMode] = useReducer(modeReducer, INITIAL_MODE)
  const staffMode = mode === 'staff'
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerNotice, setPickerNotice] = useState<string | null>(null)
  const [pendingEntry, setPendingEntry] = useState<{ member: StaffMember; missing: { productId: string; name: string }[] } | null>(null)
  const [leaveStaffOnClose, setLeaveStaffOnClose] = useState(false)
  const [sale] = useState(() => createSaleSession({ registerSale: (input) => actions.registerSale(input) }))

  // Hidratación manual del carrito (evita desajustes con el HTML del servidor).
  useEffect(() => {
    void useCartStore.persist.rehydrate()
  }, [])

  // Reconciliar el carrito con los productos actuales. Con lista vacía no se toca nada:
  // los get* devuelven [] ante un error y no hay que vaciar el carrito por eso.
  const reconcileKey = cashSession && products.length > 0 ? products : null
  useEffect(() => {
    if (!hydrated || !reconcileKey) return
    const changes = useCartStore.getState().reconcile(reconcileKey)
    if (changes.length > 0) setNotices(changes.map((c) => describeChange(c, formatCurrency)))
  }, [hydrated, reconcileKey])

  const stockById = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p.stockQuantity])), [products])
  const quantities = useMemo(() => Object.fromEntries(items.map((i) => [i.productId, i.quantity])), [items])
  // En modo personal el carrito se muestra a costo; el store conserva siempre los precios de venta.
  const viewItems = useMemo(() => (staffMode ? staffCartItems(items, products) : items), [staffMode, items, products])
  const missingCost = useMemo(() => (staffMode ? itemsWithoutCost(items, products) : []), [staffMode, items, products])
  const shownIssues = useMemo(() => {
    const extra = Object.fromEntries(missingCost.map((i) => [i.productId, 'Sin costo cargado: quitalo para anotar el consumo.']))
    return { ...issues, ...extra }
  }, [issues, missingCost])
  const total = cartTotal(viewItems)
  const count = cartCount(items)
  const loadStaff = useCallback(() => actions.getStaffMembers(), [actions])

  function enterStaff(member: StaffMember) {
    dispatchMode({ type: 'select', staff: member })
    sale.reset()
  }
  function exitStaff() {
    dispatchMode({ type: 'exit' })
    sale.reset()
  }
  function pickStaff(member: StaffMember) {
    setPickerOpen(false)
    setPickerNotice(null)
    if (staffMode) return enterStaff(member)
    const missing = itemsWithoutCost(useCartStore.getState().items, products)
    if (missing.length > 0) setPendingEntry({ member, missing })
    else enterStaff(member)
  }
  function confirmEntry() {
    if (!pendingEntry) return
    const store = useCartStore.getState()
    store.replaceItems(removeItems(store.items, pendingEntry.missing.map((m) => m.productId)))
    enterStaff(pendingEntry.member)
    setPendingEntry(null)
  }

  const clearIssue = (id: string) =>
    setIssues((prev) => {
      if (!(id in prev)) return prev
      const { [id]: _removed, ...rest } = prev
      void _removed
      return rest
    })

  function handleBlocking(o: Extract<SaleOutcome, { kind: 'insufficient_stock' | 'no_cash_session' | 'cost_not_set' | 'staff_not_found' }>) {
    setCheckoutOpen(false)
    if (o.kind === 'staff_not_found') {
      dispatchMode({ type: 'clear_staff' })
      setPickerNotice('Ese empleado ya no está disponible. Elegí otro: el carrito se conservó y no se anotó nada.')
      setPickerOpen(true)
      return
    }
    if (o.kind === 'cost_not_set') {
      const name = useCartStore.getState().items.find((i) => i.productId === o.productId)?.name ?? 'El producto'
      useCartStore.getState().replaceItems(removeItems(useCartStore.getState().items, [o.productId]))
      setNotices([`“${name}” no tiene costo cargado y se quitó del carrito. No se anotó nada: revisá el resto y volvé a anotar.`])
      router.refresh()
      return
    }
    if (o.kind === 'no_cash_session') {
      setLastClose(null)
      setNoCashNotice('La caja se cerró desde otro dispositivo. El carrito se conservó: abrí una caja nueva para cobrarlo.')
      router.refresh()
      return
    }
    const fix = applyInsufficientStock(useCartStore.getState().items, o.productId, o.availableStock)
    useCartStore.getState().replaceItems(fix.items)
    if (fix.kind === 'removed') {
      setNotices([`“${fix.name ?? 'El producto'}” se quedó sin stock y se quitó del carrito. No se cobró nada: revisá el resto y volvé a cobrar.`])
    } else if (fix.kind === 'reduced') {
      setIssues({ [o.productId]: `Solo quedan ${fix.to}: ajustamos la cantidad.` })
      setNotices([`Cambió el stock de “${fix.name}”: ahora podés llevar ${fix.to}. No se cobró nada; revisá el carrito y volvé a cobrar.`])
    } else {
      setNotices([o.message])
    }
    router.refresh() // stock actualizado en la grilla
  }

  function handleAdd(p: Product) {
    if (staffMode && p.costPrice === null) return
    useCartStore.getState().add(p, p.stockQuantity)
    clearIssue(p.id)
  }

  function requestCloseCash() {
    if (items.length > 0) setWarnClose(true)
    else setScreen('close')
  }

  // Cada paso de la caja reemplaza la pantalla entera: arranca desde arriba.
  const step = lastClose ? afterClose : screen
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  function leaveReceipt(next: 'closed' | 'open') {
    setAfterClose(next)
    setScreen('pos')
    router.refresh()
  }

  if (lastClose && afterClose === 'receipt') {
    return <CashReceipt result={lastClose} userMenu={userMenu} onNextShift={() => leaveReceipt('open')} onFinish={() => leaveReceipt('closed')} />
  }

  // Hasta que llega el refresco, la sesión recién cerrada puede seguir en las props: no volver al mostrador con ella.
  if (!cashSession || cashSession.id === lastClose?.session.id) {
    if (lastClose && afterClose === 'closed') {
      return <ClosedCashScreen result={lastClose} userMenu={userMenu} onOpen={() => setAfterClose('open')} />
    }
    return (
      <OpenCashScreen
        actions={actions}
        cartCount={hydrated ? count : 0}
        notice={noCashNotice}
        userMenu={userMenu}
        lastCounted={lastClose?.session.countedCash ?? null}
        onOpened={() => {
          setLastClose(null)
          setAfterClose('open')
          setNoCashNotice(null)
        }}
      />
    )
  }

  if (screen === 'close') {
    return (
      <CloseCashScreen
        openedByName={cashSession.openedByName}
        actions={actions}
        openedAt={cashSession.openedAt}
        onCancel={() => setScreen('pos')}
        onClosed={(r) => {
          useCartStore.getState().clear()
          dispatchMode({ type: 'exit' })
          setIssues({})
          setNotices([])
          setNoCashNotice(null)
          setLastClose(r)
          setAfterClose('receipt')
        }}
      />
    )
  }

  return (
    <div className="flex h-[calc(100dvh-var(--demo-bar,0px))] flex-col">
      <KioskHeader
        openedAt={cashSession.openedAt}
        onCloseCash={requestCloseCash}
        userMenu={userMenu}
        mode={mode}
        onChooseStaff={() => setPickerOpen(true)}
        onBackToSale={exitStaff}
      />
      {staffMode ? <StaffModeBar name={staff?.fullName ?? null} onChange={() => setPickerOpen(true)} onExit={exitStaff} /> : null}
      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col px-4 pt-3 max-lg:pb-32">
          <ProductGrid products={products} quantities={hydrated ? quantities : {}} onAdd={handleAdd} staffMode={staffMode} />
        </main>
        <CartPanel
          hydrated={hydrated}
          items={hydrated ? viewItems : []}
          total={total}
          count={count}
          stockById={stockById}
          issues={shownIssues}
          staffMode={staffMode}
          checkoutBlocked={staffMode && (staff === null || missingCost.length > 0)}
          notices={notices}
          onDismissNotices={() => {
            setNotices([])
            setIssues({})
          }}
          onIncrement={(id) => {
            useCartStore.getState().increment(id, stockById[id])
            clearIssue(id)
          }}
          onDecrement={(id) => {
            useCartStore.getState().decrement(id)
            clearIssue(id)
          }}
          onRemove={(id) => {
            useCartStore.getState().remove(id)
            clearIssue(id)
          }}
          onClear={() => {
            useCartStore.getState().clear()
            setIssues({})
            setNotices([])
          }}
          onCheckout={() => setCheckoutOpen(true)}
        />
      </div>

      <CheckoutDialog
        open={checkoutOpen}
        items={viewItems}
        total={total}
        sale={sale}
        staff={staffMode && staff ? { id: staff.id, name: staff.fullName } : null}
        onSuccess={() => {
          useCartStore.getState().clear()
          setIssues({})
          setNotices([])
          // El kiosco vuelve a "Venta" al cerrar el comprobante (la banda sigue visible mientras tanto).
          if (staffMode) setLeaveStaffOnClose(true)
        }}
        onBlockingOutcome={handleBlocking}
        onClose={() => {
          setCheckoutOpen(false)
          if (leaveStaffOnClose) {
            setLeaveStaffOnClose(false)
            dispatchMode({ type: 'sale_done' })
          }
        }}
      />

      <StaffPicker open={pickerOpen} load={loadStaff} currentId={staff?.id ?? null} notice={pickerNotice} onPick={pickStaff} onClose={() => { setPickerOpen(false); setPickerNotice(null) }} />

      <ConfirmDialog
        open={pendingEntry !== null}
        title="Hay productos sin costo"
        confirmLabel="Quitarlos y continuar"
        cancelLabel="Quedarme en Venta"
        danger
        onCancel={() => setPendingEntry(null)}
        onConfirm={confirmEntry}
      >
        Estos productos no tienen costo cargado y no se pueden vender al personal. Se quitan del carrito:
        <ul className="mt-2 list-disc pl-5">
          {pendingEntry?.missing.map((m) => <li key={m.productId}>{m.name}</li>)}
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        open={warnClose}
        title="Hay productos en el carrito"
        confirmLabel="Cerrar caja igual"
        cancelLabel="Volver a vender"
        danger
        onCancel={() => setWarnClose(false)}
        onConfirm={() => {
          setWarnClose(false)
          setScreen('close')
        }}
      >
        El carrito tiene {count} {count === 1 ? 'unidad' : 'unidades'} sin cobrar ({formatCurrency(total)}). Si cerrás la caja igual, el carrito se vacía.
      </ConfirmDialog>
    </div>
  )
}
