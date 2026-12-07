"use client";

import { promotionSavingsLabel } from "@/lib/promotions";
import { REFERRALS_ENABLED } from "@/lib/referral-settings";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { allocateOrderDiscount } from "@/lib/allocate-order-discount";
import ReferrersManager from "@/components/ReferrersManager";
import PromoCodesManager from "@/components/PromoCodesManager";
import { PROMOTIONS_ENABLED } from "@/lib/promotions";
import AdsManager from "@/components/AdsManager";
import SiteHeader from "@/components/SiteHeader";
import UnpaidOrderCountdown from "@/components/UnpaidOrderCountdown";
import { detectTrackingCarrier, getTrackingCarrier, getTrackingUrl } from "@/lib/tracking";

type OrderItem = {
  id: number;
  product_code?: string;
  name: string;
  price: number;
  quantity: number;
  line_total?: number;
  cost_per_unit_at_sale?: number;
  profit_per_unit_at_sale?: number;
  total_cost_at_sale?: number;
  total_profit_at_sale?: number;
};

type PaymentMethod = {
  id: string;
  name: string;
  display_label: string;
  enabled: boolean;
  account_value: string | null;
  instructions: string | null;
  theme_light: string | null;
  theme_border: string | null;
  theme_text: string | null;
  sort_order: number;
};

type ShippingMethod = {
  id: string;
  name: string;
  display_label: string;
  description: string | null;
  price: number;
  enabled: boolean;
  sort_order: number;
  logo_url: string | null;
};

type Order = {
  id: string;
  created_at: string;
  payment_due_at: string | null;
  payment_reminder_sent_at: string | null;
  seller_code: string;
  customer_name: string;
  customer_email: string;
  order_number: string;
  customer_phone: string;
  customer_address: string;
  payment_method: string;
  items: OrderItem[];
  subtotal: number | null;
  promo_code?: string | null;
  discount_amount?: number;
  shipping_discount_amount?: number;
  shipping_method: string | null;
  shipping_label: string | null;
  shipping_description: string | null;
  shipping_price: number | null;
  total: number;
  order_status: string | null;
  payment_status: string | null;
  tracking_number: string | null;
  tracking_carrier: "ups" | "usps" | null;
  seller_paid: boolean | null;
  payout_date: string | null;
  payout_reference: string | null;
  inventory_restocked: boolean;
};

type OrderEditDraft = {
  id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  customer_address: string;
  payment_method: string;
  shipping_method: string;
  shipping_label: string;
  shipping_description: string;
  shipping_price: number;
  subtotal: number;
  promo_code: string | null;
  discount_amount: number;
  shipping_discount_amount: number;
  total: number;
};

type SiteSettings = {
  id: string;
  site_name: string;
  logo_url: string | null;
  email_logo_url: string | null;
  contact_email: string | null;
  whatsapp_number: string | null;
  tiktok_url: string | null; // Legacy Instagram setting.
  tiktok_profile_url?: string | null;
  footer_text: string | null;
  reseller_mode_enabled: boolean;
  show_reference_code: boolean;
  default_seller_code: string | null;
  primary_color: string | null;
};


type Seller = {
  seller_code: string;
  seller_name: string;
  commission_percent: number;
};

type InventoryItem = {
  id: string;
  product_code: string;
  product_name: string;
  product_spec: string | null;
  price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  image_url: string | null;
  active: boolean;
  visible_when_out_of_stock: boolean;
};


type ProductVariant = {
  id: string;
  product_id: string;
  product_code: string;
  label: string;
  image_url: string | null;
  price_zone1: number;
  price_zone2: number;
  stock_quantity: number;
  low_stock_threshold: number;
  cost_per_unit: number | null;
  margin_notes: string | null;
  active: boolean;
  visible_when_out_of_stock: boolean;
  theme_light: string | null;
  theme_border: string | null;
  theme_text: string | null;
  kit_description: string | null;
  kit_items: string[] | null;

  protocol_image_url: string | null;
  coa_image_url: string | null;
  coa_list: CoaEntry[] | null;
  sort_order: number;
  product_name?: string;
};

type CoaEntry = {
  name: string;
  date: string;
  purity: string;
  imageUrl: string;
};

type TabName =
  | "dashboard"
  | "orders"
  | "earnings"
  | "products"
  | "settings"
  | "payments"
  | "inventory-margins"
  | "ads"
  | "promo-codes"
  | "referrals";




const PRODUCT_CATEGORIES = [
  "GLP-1 / Weight Loss",
  "Beauty",
  "Longevity",
  "Healing / Recovery",
  "Performance",
  "Wellness",
  "Supplies",
];



function statusBadgeClass(status: string | null) {
  const value = status || "pending";

  if (value === "paid" || value === "delivered") return "bg-green-100 text-green-700";
  if (value === "shipped" || value === "processing") return "bg-blue-100 text-blue-700";
  if (value === "cancelled" || value === "refunded") return "bg-red-100 text-red-700";

  return "bg-yellow-100 text-yellow-700";
}

function DashboardIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none">
      <path d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function OrdersIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none">
      <path d="M21 8l-9-5-9 5 9 5 9-5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M3 8v8l9 5 9-5V8" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 13v8" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function EarningsIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none">
      <path d="M12 2v20M17 7.5c0-2-2-3-5-3s-5 1-5 3 2 3 5 3 5 1 5 3-2 3-5 3-5-1-5-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function InventoryIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none">
      <path d="M4 7h16M6 7v13h12V7M9 11h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 7V4h8v3" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function orderPromoSavings(order: Order) {
  return Number(order.discount_amount || 0) + Number(order.shipping_discount_amount || 0);
}

function PriceTagIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z" />
      <circle cx="8" cy="8" r="1" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="3"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21H9.6v-.1a1.7 1.7 0 0 0-1.4-1.7 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 3.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H2V9.6h.1A1.7 1.7 0 0 0 3.8 8.2a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 8.2 3.8a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V2h4v.1A1.7 1.7 0 0 0 15 3.8a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 20.2 8.2a1.7 1.7 0 0 0 .6 1 1.7 1.7 0 0 0 1.1.4h.1v4h-.1a1.7 1.7 0 0 0-1.7 1.4Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PaymentsIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M3 9h18"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M7 15h4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function AffiliatesIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="9"
        cy="8"
        r="3"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle
        cx="17"
        cy="9"
        r="2.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M3.5 19c.5-3.4 2.5-5.2 5.5-5.2s5 1.8 5.5 5.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14.5 14.5c2.9-.5 5.2 1 6 4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MarginsIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 19V5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M4 19h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="m7 15 4-4 3 2 5-6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 7h3v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SalesChart({ orders }: { orders: Order[] }) {
  const chartData = useMemo(() => {
    const now = new Date();

    const months = Array.from({ length: 5 }).map((_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (4 - index), 1);

      return {
        label: date.toLocaleString("en-US", { month: "short" }),
        month: date.getMonth(),
        year: date.getFullYear(),
        total: 0,
      };
    });

    orders.forEach((order) => {
      const status = String(order.order_status || "").toLowerCase();
      if (status.includes("cancel")) return;

      const amount = Number(order.total || 0);
      if (!amount) return;

      const orderDate = new Date(order.created_at);

      const match = months.find(
        (month) =>
          month.month === orderDate.getMonth() &&
          month.year === orderDate.getFullYear()
      );

      if (match) {
        match.total += amount;
      }
    });

    return months;
  }, [orders]);

  const maxValue = Math.max(...chartData.map((item) => item.total), 100);

  const width = 600;
  const height = 230;
  const leftPadding = 46;
  const rightPadding = 20;
  const topPadding = 20;
  const bottomPadding = 35;
  const chartWidth = width - leftPadding - rightPadding;
  const chartHeight = height - topPadding - bottomPadding;

  const points = chartData.map((item, index) => {
    const x = leftPadding + (chartWidth / (chartData.length - 1 || 1)) * index;
    const y = topPadding + chartHeight - (item.total / maxValue) * chartHeight;

    return { x, y, ...item };
  });

  const linePath = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${topPadding + chartHeight
    } L ${leftPadding} ${topPadding + chartHeight} Z`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-[#5F554C]">Last 5 Months Sales</h2>
      <p className="mb-5 text-sm text-[#6F655C]">
        Based on non-cancelled orders.
      </p>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
          {gridLines.map((line) => {
            const y = topPadding + chartHeight - line * chartHeight;
            const value = maxValue * line;

            return (
              <g key={line}>
                <line
                  x1={leftPadding}
                  y1={y}
                  x2={width - rightPadding}
                  y2={y}
                  stroke="#E6E0D8"
                  strokeWidth="1"
                />
                <text x="8" y={y + 4} fontSize="11" fill="#7F756B">
                  ${Math.round(value)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="#F0ECE6" opacity="0.9" />
          <path
            d={linePath}
            fill="none"
            stroke="#A79B8E"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((point) => (
            <g key={`${point.label}-${point.x}`}>
              <circle cx={point.x} cy={point.y} r="4.5" fill="#A79B8E" />
              <text x={point.x} y={height - 10} fontSize="11" fill="#7F756B" textAnchor="middle">
                {point.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

const ORDERS_PAGE_SIZE = 10;

export default function MasterAdminClient() {
  const [password, setPassword] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [loginPending, setLoginPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/session", { cache: "no-store", signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.authenticated) {
          sessionStorage.setItem("ae_elixir_admin_logged_in", "true");
          setLoggedIn(true);
          void loadData();
        } else sessionStorage.removeItem("ae_elixir_admin_logged_in");
        window.dispatchEvent(new Event("ae-admin-auth-change"));
      }).catch(() => {});
    return () => controller.abort();
  }, []);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paymentDrafts, setPaymentDrafts] = useState<
    Record<string, Partial<PaymentMethod>>
  >({});

  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [shippingDrafts, setShippingDrafts] = useState<
    Record<string, Partial<ShippingMethod>>
  >({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [reportOrders, setReportOrders] = useState<Order[]>([]);
  const [orderDrafts, setOrderDrafts] = useState<
    Record<string, Partial<Order>>
  >({});

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editOrderDraft, setEditOrderDraft] = useState<OrderEditDraft | null>(
    null
  );
  const [savingOrderEdit, setSavingOrderEdit] = useState(false);

  const [openEmailMenuOrderId, setOpenEmailMenuOrderId] = useState<string | null>(
    null
  );

  const [emailSendingKey, setEmailSendingKey] = useState<string | null>(null);

  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [orderPage, setOrderPage] = useState(0);
  const [ordersHasMore, setOrdersHasMore] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderDetailsExporting, setOrderDetailsExporting] = useState(false);
  const [singleOrderSearch, setSingleOrderSearch] = useState("");
  const [singleOrderSnapshot, setSingleOrderSnapshot] = useState<Order | null>(null);
  const [singleOrderLoading, setSingleOrderLoading] = useState(false);
  const [singleOrderError, setSingleOrderError] = useState("");
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [productVariants, setProductVariants] = useState<ProductVariant[]>([]);
  const [expandedVariants, setExpandedVariants] = useState<
    Record<string, boolean>
  >({});
  const [adminProducts, setAdminProducts] = useState<any[]>([]);
  const [variantDrafts, setVariantDrafts] = useState<Record<string, Partial<ProductVariant>>>({});
  const [newCoaDrafts, setNewCoaDrafts] = useState<
    Record<string, Partial<CoaEntry>>
  >({});
  const [marginCostInputs, setMarginCostInputs] = useState<Record<string, string>>({});
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProductNameId, setEditingProductNameId] = useState<string | null>(null);
  const [productNameDraft, setProductNameDraft] = useState("");
  const [savingProductName, setSavingProductName] = useState(false);

  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [siteSettingsDraft, setSiteSettingsDraft] = useState<Partial<SiteSettings>>({});

  const [newProduct, setNewProduct] = useState({
    name: "",
    slug: "",
    category: "Weight Loss",
    description: "",
  });

  const [showAddVariant, setShowAddVariant] = useState(false);

  const [newVariant, setNewVariant] = useState({
    product_id: "",
    product_code: "",
    label: "",
    price_zone1: 0,
    price_zone2: 0,
    stock_quantity: 0,
    cost_per_unit: 0,
    margin_notes: "",
  });

  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabName>("dashboard");

  const [salesPeriod, setSalesPeriod] = useState<
    "all" | "this-month" | "last-month" | "custom"
  >("this-month");

  const [discountCodeFilter, setDiscountCodeFilter] = useState("");

  const [salesMonth, setSalesMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );

  const [marginSection, setMarginSection] = useState<"sales" | "inventory" | "discounts" | "single-order">(
    "sales"
  );

  async function loadOrders({
    page = 0,
    append = false,
    search = orderSearch,
    orderStatus = orderStatusFilter,
    paymentStatus = paymentStatusFilter,
  }: {
    page?: number;
    append?: boolean;
    search?: string;
    orderStatus?: string;
    paymentStatus?: string;
  } = {}) {
    setOrdersLoading(true);

    const from = page * ORDERS_PAGE_SIZE;
    const to = from + ORDERS_PAGE_SIZE - 1;

    let query = supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .range(from, to);

    if (orderStatus !== "all") {
      query = query.eq("order_status", orderStatus);
    }

    if (paymentStatus !== "all") {
      query = query.eq("payment_status", paymentStatus);
    }

    const cleanSearch = search.trim();

    if (cleanSearch) {
      const safeSearch = cleanSearch.replace(/[,%]/g, "");

      query = query.or(
        `customer_name.ilike.%${safeSearch}%,customer_email.ilike.%${safeSearch}%,customer_phone.ilike.%${safeSearch}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      alert(error.message);
      setOrdersLoading(false);
      return;
    }

    setOrders((current) =>
      append ? [...current, ...(data || [])] : data || []
    );

    setOrderPage(page);
    setOrdersHasMore((data || []).length === ORDERS_PAGE_SIZE);
    setOrdersLoading(false);
  }


  async function loadReportOrders() {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .range(0, 9999);

    if (error) {
      console.error("REPORT ORDERS LOAD ERROR:", error);
      return;
    }

    setReportOrders(data || []);
  }

  async function loadData() {
    setLoading(true);

    await Promise.all([
      loadOrders({
        page: 0,
        append: false,
      }),
      loadReportOrders(),
    ]);

    const { data: settingsData, error: settingsError } = await supabase
      .from("site_settings")
      .select("*")
      .limit(1)
      .single();

    if (settingsError) {
      console.error("SETTINGS LOAD ERROR:", settingsError);
    } else {
      setSiteSettings(settingsData);
      setSiteSettingsDraft({});
    }

    const { data: paymentData, error: paymentError } = await supabase
      .from("payment_methods")
      .select("*")
      .order("sort_order", { ascending: true });

    if (paymentError) {
      console.error("PAYMENT METHODS LOAD ERROR:", paymentError);
    } else {
      setPaymentMethods(paymentData || []);
      setPaymentDrafts({});
    }


    const { data: shippingData, error: shippingError } = await supabase
      .from("shipping_methods")
      .select("*")
      .order("sort_order", { ascending: true });

    if (shippingError) {
      console.error("SHIPPING METHODS LOAD ERROR:", shippingError);
    } else {
      setShippingMethods(shippingData || []);
      setShippingDrafts({});
    }

    const { data: sellerData, error: sellerError } = await supabase
      .from("sellers")
      .select("seller_code, seller_name, commission_percent");

    if (sellerError) {
      alert(sellerError.message);
      setLoading(false);
      return;
    }

    const { data: inventoryData, error: inventoryError } = await supabase
      .from("inventory")
      .select("*")
      .order("product_name", { ascending: true });

    if (inventoryError) {
      alert(inventoryError.message);
      setLoading(false);
      return;
    }

    const { data: variantData, error: variantError } = await supabase
      .from("product_variants")
      .select("*")
      .order("sort_order", { ascending: true });

    if (variantError) {
      alert(variantError.message);
      setLoading(false);
      return;
    }

    const { data: adminProductsData, error: adminProductsError } = await supabase
      .from("products")
      .select("*")
      .order("sort_order", { ascending: true });

    if (adminProductsError) {
      alert(adminProductsError.message);
      setLoading(false);
      return;
    }


    setSellers(sellerData || []);
    setInventory(inventoryData || []);
    setAdminProducts(adminProductsData || []);
    setProductVariants(
      (variantData || []).map((variant: any) => {
        const parentProduct = (adminProductsData || []).find(
          (product: any) => product.id === variant.product_id
        );

        return {
          ...variant,
          product_name: parentProduct?.name || variant.product_code,
        };
      })
    );
    setLoading(false);
  }

  async function handleLogin() {
    if (loginPending) return;
    setLoginPending(true);
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not sign in.");
      sessionStorage.setItem("ae_elixir_admin_logged_in", "true");
      window.dispatchEvent(new Event("ae-admin-auth-change"));
      setLoggedIn(true);
      setPassword("");
      await loadData();
    } catch (error) { alert(error instanceof Error ? error.message : "Could not sign in."); }
    finally { setLoginPending(false); }
  }

  async function handleLogout() {
    try {
      const response = await fetch("/api/admin/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      sessionStorage.removeItem("ae_elixir_admin_logged_in");
      window.dispatchEvent(new Event("ae-admin-auth-change"));
      setLoggedIn(false);
      setActiveTab("dashboard");
    } catch (error) { alert(error instanceof Error ? error.message : "Could not sign out."); }
  }


  function updatePaymentDraft(
    paymentId: string,
    updates: Partial<PaymentMethod>
  ) {
    setPaymentDrafts((current) => ({
      ...current,
      [paymentId]: {
        ...current[paymentId],
        ...updates,
      },
    }));
  }

  async function savePaymentMethod(paymentId: string) {
    const updates = paymentDrafts[paymentId];

    if (!updates || Object.keys(updates).length === 0) return;

    const { data, error } = await supabase
      .from("payment_methods")
      .update(updates)
      .eq("id", paymentId)
      .select("*")
      .single();

    if (error) {
      console.error("SAVE PAYMENT METHOD ERROR:", error);
      alert(error.message);
      return;
    }

    setPaymentMethods((current) =>
      current.map((method) =>
        method.id === paymentId ? data : method
      )
    );

    setPaymentDrafts((current) => {
      const copy = { ...current };
      delete copy[paymentId];
      return copy;
    });
  }


  function updateShippingDraft(
    shippingId: string,
    updates: Partial<ShippingMethod>
  ) {
    setShippingDrafts((current) => ({
      ...current,
      [shippingId]: {
        ...current[shippingId],
        ...updates,
      },
    }));
  }

  async function saveShippingMethod(shippingId: string) {
    const updates = shippingDrafts[shippingId];

    if (!updates || Object.keys(updates).length === 0) return;

    const { error } = await supabase
      .from("shipping_methods")
      .update(updates)
      .eq("id", shippingId);

    if (error) {
      alert(error.message);
      return;
    }

    setShippingMethods((current) =>
      current.map((method) =>
        method.id === shippingId ? { ...method, ...updates } : method
      )
    );

    setShippingDrafts((current) => {
      const copy = { ...current };
      delete copy[shippingId];
      return copy;
    });
  }


  async function restockInventoryForOrder(order: Order) {
    if (order.inventory_restocked) return;

    for (const item of order.items || []) {
      if (!item.product_code) {
        throw new Error(
          `Missing product code for ${item.name}. Stock could not be restored.`
        );
      }

      const { data, error } = await supabase
        .from("product_variants")
        .select("stock_quantity")
        .eq("product_code", item.product_code)
        .single();

      if (error || !data) {
        throw new Error(`Product variant not found: ${item.name}`);
      }

      const currentStock = Number(data.stock_quantity || 0);
      const quantityToRestore = Number(item.quantity || 0);
      const newStock = currentStock + quantityToRestore;

      const { error: updateError } = await supabase
        .from("product_variants")
        .update({ stock_quantity: newStock })
        .eq("product_code", item.product_code);

      if (updateError) {
        throw new Error(`Could not restock ${item.name}`);
      }
    }
  }

  function updateOrderDraft(
    orderId: string,
    updates: Partial<Order>
  ) {
    setOrderDrafts((current) => ({
      ...current,
      [orderId]: {
        ...current[orderId],
        ...updates,
      },
    }));
  }

  function openOrderEditModal(order: Order) {
    const subtotal = Number(
      order.subtotal ?? Number(order.total || 0) - Number(order.shipping_price || 0)
    );

    setEditingOrderId(order.id);

    setEditOrderDraft({
      id: order.id,
      customer_name: order.customer_name || "",
      customer_email: order.customer_email || "",
      customer_phone: order.customer_phone || "",
      customer_address: order.customer_address || "",
      payment_method: order.payment_method || "",
      shipping_method: order.shipping_method || "",
      shipping_label: order.shipping_label || "",
      shipping_description: order.shipping_description || "",
      shipping_price: Number(order.shipping_price || 0),
      subtotal,
      promo_code: order.promo_code || null,
      discount_amount: Number(order.discount_amount || 0),
      shipping_discount_amount: Number(order.shipping_discount_amount || 0),
      total: subtotal + Number(order.shipping_price || 0) - orderPromoSavings(order),
    });
  }

  function closeOrderEditModal() {
    setEditingOrderId(null);
    setEditOrderDraft(null);
    setSavingOrderEdit(false);
  }

  function updateOrderEditDraft(updates: Partial<OrderEditDraft>) {
    setEditOrderDraft((current) => {
      if (!current) return current;

      return {
        ...current,
        ...updates,
      };
    });
  }

  function handleEditShippingChange(shippingMethodName: string) {
    const selectedShipping = shippingMethods.find(
      (method) => method.name === shippingMethodName
    );

    setEditOrderDraft((current) => {
      if (!current) return current;

      const shippingPrice = Number(selectedShipping?.price || 0);
      const subtotal = Number(current.subtotal || 0);

      return {
        ...current,
        shipping_method: selectedShipping?.name || "",
        shipping_label: selectedShipping?.display_label || "",
        shipping_description: selectedShipping?.description || "",
        shipping_price: shippingPrice,
        total: subtotal - current.discount_amount + shippingPrice,
      };
    });
  }

  async function saveOrderEdit() {
    if (!editOrderDraft) return;

    if (
      !editOrderDraft.customer_name.trim() ||
      !editOrderDraft.customer_email.trim() ||
      !editOrderDraft.customer_phone.trim() ||
      !editOrderDraft.customer_address.trim()
    ) {
      alert("Customer name, email, phone, and address are required.");
      return;
    }

    setSavingOrderEdit(true);

    const updates: Partial<Order> = {
      customer_name: editOrderDraft.customer_name.trim(),
      customer_email: editOrderDraft.customer_email.trim(),
      customer_phone: editOrderDraft.customer_phone.trim(),
      customer_address: editOrderDraft.customer_address.trim(),
      payment_method: editOrderDraft.payment_method,
      shipping_method: editOrderDraft.shipping_method,
      shipping_label: editOrderDraft.shipping_label,
      shipping_description: editOrderDraft.shipping_description,
      shipping_price: Number(editOrderDraft.shipping_price || 0),
      subtotal: Number(editOrderDraft.subtotal || 0),
      total: Number(editOrderDraft.total || 0),
    };

    const { error } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", editOrderDraft.id);

    if (error) {
      alert(error.message);
      setSavingOrderEdit(false);
      return;
    }

    setOrders((current) =>
      current.map((order) =>
        order.id === editOrderDraft.id
          ? {
            ...order,
            ...updates,
          }
          : order
      )
    );

    closeOrderEditModal();
  }

  async function saveOrder(orderId: string) {
    const updates = orderDrafts[orderId];

    if (!updates || Object.keys(updates).length === 0) {
      return;
    }

    const order = orders.find((item) => item.id === orderId);

    if (!order) {
      alert("Order not found.");
      return;
    }

    const currentOrderStatus = String(
      order.order_status || "pending"
    ).toLowerCase();

    const nextOrderStatus = String(
      updates.order_status ?? order.order_status ?? "pending"
    ).toLowerCase();

    if (currentOrderStatus === "cancelled") {
      const allowedKeys = ["payment_status"];

      const invalidKeys = Object.keys(updates).filter(
        (key) => !allowedKeys.includes(key)
      );

      if (invalidKeys.length > 0) {
        alert(
          "This order is already cancelled. Only the payment status can be changed."
        );
        return;
      }
    }

    if (
      nextOrderStatus === "cancelled" &&
      currentOrderStatus !== "cancelled"
    ) {
      const orderNumber = order.id.slice(0, 8).toUpperCase();

      const shouldCancel = window.confirm(
        `Cancel order #${orderNumber}?\n\nThis will return the ordered items back to inventory. This action should only be used if the order is truly cancelled.`
      );

      if (!shouldCancel) {
        return;
      }
    }

    const numberToSave = String(
      updates.tracking_number !== undefined
        ? updates.tracking_number || ""
        : order.tracking_number || ""
    ).trim();
    const carrierToSave = getTrackingCarrier(
      numberToSave,
      updates.tracking_carrier !== undefined
        ? updates.tracking_carrier
        : order.tracking_carrier
    );

    if (numberToSave && !carrierToSave) {
      alert("Select UPS or USPS for this tracking number before saving.");
      return;
    }

    // Keep the carrier in the same order record as its tracking number.
    if (updates.tracking_number !== undefined || updates.tracking_carrier !== undefined) {
      updates.tracking_number = numberToSave || null;
      updates.tracking_carrier = numberToSave ? carrierToSave : null;
    }

    const saved = await updateOrder(orderId, updates);
    if (!saved) return;

    const newTrackingNumber = updates.tracking_number;
    const oldTrackingNumber = order?.tracking_number;

    if (
      newTrackingNumber &&
      newTrackingNumber !== oldTrackingNumber &&
      order?.customer_email
    ) {
      const displayOrderNumber = order.id
        .slice(0, 8)
        .toUpperCase();

      const trackingEmailResponse = await fetch(
        "/api/send-tracking-email",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            orderNumber: displayOrderNumber,
            customerName: order.customer_name || "",
            customerEmail: order.customer_email,
            trackingNumber: newTrackingNumber,
            trackingCarrier: carrierToSave,
          }),
        }
      );

      const trackingEmailResult =
        await trackingEmailResponse.json();

      if (!trackingEmailResponse.ok) {
        console.error(
          "Tracking email failed:",
          trackingEmailResult
        );

        alert(
          trackingEmailResult?.error ||
          "Order saved, but the tracking email could not be sent."
        );
      } else {
        console.log(
          "Tracking email sent successfully:",
          trackingEmailResult
        );
      }
    }

    setOrderDrafts((current) => {
      const copy = { ...current };
      delete copy[orderId];
      return copy;
    });
  }

  function getOrderPaymentMethod(order: Order) {
    const savedPayment = String(order.payment_method || "").toLowerCase();

    return paymentMethods.find((method) => {
      const methodName = String(method.name || "").toLowerCase();
      const methodLabel = String(method.display_label || "").toLowerCase();

      return methodName === savedPayment || methodLabel === savedPayment;
    });
  }

  async function resendNewOrderEmail(order: Order) {
    if (!order.customer_email) {
      alert("This order does not have a customer email.");
      return;
    }

    const orderNumber =
      order.order_number || order.id.slice(0, 8).toUpperCase();

    const selectedPaymentMethod = getOrderPaymentMethod(order);

    const sendingKey = `${order.id}-new-order`;

    setEmailSendingKey(sendingKey);

    try {
      const response = await fetch("/api/send-order-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orderNumber,
          customerName: order.customer_name || "",
          customerEmail: order.customer_email,
          paymentMethod: order.payment_method || "",
          paymentMethodLabel:
            selectedPaymentMethod?.display_label || order.payment_method || "",
          paymentAccountValue: selectedPaymentMethod?.account_value || "",
          paymentInstructions: selectedPaymentMethod?.instructions || "",
          whatsAppUrl: "",
          items: order.items || [],
          subtotal: Number(order.subtotal ?? order.total ?? 0),
          promoCode: order.promo_code || null,
          discountAmount: Number(order.discount_amount || 0),
          shippingDiscountAmount: Number(order.shipping_discount_amount || 0),
          shippingMethodLabel: order.shipping_label || "Shipping",
          shippingDescription: order.shipping_description || "",
          shippingPrice: Number(order.shipping_price || 0),
          total: Number(order.total || 0),
          suppressAdminEmail: true,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        console.error("Resend order email failed:", result);
        alert(result?.error || "Could not resend the order email.");
        return;
      }

      alert(`Order confirmation resent to ${order.customer_email}.`);
      setOpenEmailMenuOrderId(null);
    } catch (error) {
      console.error("Resend order email error:", error);
      alert("Could not resend the order email.");
    } finally {
      setEmailSendingKey(null);
    }
  }

  async function resendTrackingEmail(order: Order) {
    // Resend only the saved tracking information, never unsaved changes.
    if (
      orderDrafts[order.id]?.tracking_number !== undefined ||
      orderDrafts[order.id]?.tracking_carrier !== undefined
    ) {
      alert("Save the tracking changes before resending the email.");
      return;
    }

    const trackingNumber = String(order.tracking_number || "").trim();
    const trackingCarrier = getTrackingCarrier(trackingNumber, order.tracking_carrier);

    if (!order.customer_email) {
      alert("This order does not have a customer email.");
      return;
    }

    if (!trackingNumber) {
      alert("Add a tracking number before resending the tracking email.");
      return;
    }

    if (!trackingCarrier) {
      alert("Select UPS or USPS and save the order before resending tracking.");
      return;
    }

    const orderNumber =
      order.order_number || order.id.slice(0, 8).toUpperCase();

    const sendingKey = `${order.id}-tracking`;

    setEmailSendingKey(sendingKey);

    try {
      const response = await fetch("/api/send-tracking-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orderNumber,
          customerName: order.customer_name || "",
          customerEmail: order.customer_email,
          trackingNumber,
          trackingCarrier,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        console.error("Resend tracking email failed:", result);
        alert(result?.error || "Could not resend the tracking email.");
        return;
      }

      alert(`Tracking email resent to ${order.customer_email}.`);
      setOpenEmailMenuOrderId(null);
    } catch (error) {
      console.error("Resend tracking email error:", error);
      alert("Could not resend the tracking email.");
    } finally {
      setEmailSendingKey(null);
    }
  }

  async function updateOrder(orderId: string, updates: Partial<Order>) {
    const currentOrder = orders.find((order) => order.id === orderId);

    if (updates.payout_date) {
      updates.seller_paid = true;
    }

    if (
      currentOrder &&
      updates.order_status === "cancelled" &&
      !currentOrder.inventory_restocked
    ) {
      try {
        await restockInventoryForOrder(currentOrder);
        updates.inventory_restocked = true;
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Could not restock inventory."
        );
        return false;
      }
    }

    const { error } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", orderId);

    if (error) {
      alert(error.message);
      return false;
    }

    setOrders((current) =>
      current.map((order) =>
        order.id === orderId ? { ...order, ...updates } : order
      )
    );

    await loadData();
    return true;
  }

  async function updateInventory(itemId: string, updates: Partial<InventoryItem>) {
    const { error } = await supabase
      .from("inventory")
      .update(updates)
      .eq("id", itemId);

    if (error) {
      console.error("SAVE PRODUCT VARIANT ERROR:", error);
      alert(error.message);
      return;
    }

    setInventory((current) =>
      current.map((item) =>
        item.id === itemId ? { ...item, ...updates } : item
      )
    );
  }

  function updateSiteSettingsDraft(updates: Partial<SiteSettings>) {
    setSiteSettingsDraft((current) => ({
      ...current,
      ...updates,
    }));
  }

  async function saveSiteSettings() {
    if (!siteSettings) return;

    const updates = {
      ...siteSettingsDraft,
    };

    if (Object.keys(updates).length === 0) {
      return;
    }

    if ("tiktok_profile_url" in updates) {
      const value = updates.tiktok_profile_url?.trim() || "";
      if (value) {
        try {
          const url = new URL(value);
          if (url.protocol !== "https:" || !(url.hostname === "tiktok.com" || url.hostname.endsWith(".tiktok.com")))
            throw new Error("Invalid TikTok URL");
          updates.tiktok_profile_url = url.toString();
        } catch {
          alert("Enter a full TikTok link, such as https://www.tiktok.com/@yourname, or leave it blank.");
          return;
        }
      } else updates.tiktok_profile_url = null;
    }

    const { data, error } = await supabase
      .from("site_settings")
      .update(updates)
      .eq("id", siteSettings.id)
      .select("*")
      .single();

    if (error) {
      console.error("SAVE SITE SETTINGS ERROR:", error);
      alert(error.message);
      return;
    }

    setSiteSettings(data);
    setSiteSettingsDraft({});

    window.dispatchEvent(new Event("ae-site-settings-updated"));

    alert("Settings saved successfully.");
  }


  async function uploadVariantFile(
    variantId: string,
    file: File,
    bucket: "product-images" | "protocol-images" | "coa-images",
    field: "image_url" | "protocol_image_url" | "coa_image_url"
  ) {
    const fileExt = file.name.split(".").pop();
    const fileName = `${variantId}-${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(fileName, file, {
        upsert: true,
      });

    if (uploadError) {
      alert(uploadError.message);
      return;
    }

    const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);

    updateVariantDraft(variantId, {
      [field]: data.publicUrl,
    } as Partial<ProductVariant>);
  }


  function updateNewCoaDraft(
    variantId: string,
    updates: Partial<CoaEntry>
  ) {
    setNewCoaDrafts((current) => ({
      ...current,
      [variantId]: {
        ...current[variantId],
        ...updates,
      },
    }));
  }

  function getCurrentCoaList(variant: ProductVariant): CoaEntry[] {
    const draftList = variantDrafts[variant.id]?.coa_list;

    if (Array.isArray(draftList)) {
      return draftList;
    }

    if (Array.isArray(variant.coa_list)) {
      return variant.coa_list;
    }

    return [];
  }

  const [coaUploading, setCoaUploading] = useState<Record<string, boolean>>({});

  async function uploadCoaListImage(variantId: string, file: File) {
    if (coaUploading[variantId]) return;
    setCoaUploading((prev) => ({ ...prev, [variantId]: true }));
    try {
      let imageFile = file;
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (isPdf) {
        if (file.size > 10 * 1024 * 1024) throw new Error("PDF must be 10 MB or smaller.");
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const bytes = new Uint8Array(await file.arrayBuffer());
        const loadingTask = pdfjs.getDocument({ data: bytes });
        const pdfDocument = await loadingTask.promise;
        try {
          if (pdfDocument.numPages !== 1) throw new Error("Please upload a single-page COA PDF.");
          const page = await pdfDocument.getPage(1);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(2.5, 2200 / Math.max(baseViewport.width, baseViewport.height));
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Unable to render the PDF.");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Image conversion failed.")), "image/png");
          });
          imageFile = new File([blob], file.name.replace(/\.pdf$/i, ".png"), { type: "image/png" });
        } finally {
          await loadingTask.destroy();
        }
      } else if (!file.type.startsWith("image/")) {
        throw new Error("Please select an image or a PDF file.");
      }
      const fileExt = imageFile.name.split(".").pop()?.toLowerCase() || "png";
      const fileName = `${variantId}-coa-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("coa-images")
        .upload(fileName, imageFile, { upsert: true, contentType: imageFile.type });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("coa-images").getPublicUrl(fileName);
      updateNewCoaDraft(variantId, { imageUrl: data.publicUrl });
    } catch (error) {
      alert(error instanceof Error ? error.message : "COA upload failed.");
    } finally {
      setCoaUploading((prev) => ({ ...prev, [variantId]: false }));
    }
  }

  async function addCoaEntryToVariant(variant: ProductVariant) {
    const draft = newCoaDrafts[variant.id] || {};

    if (!draft.imageUrl) {
      alert("Please upload a COA image first.");
      return;
    }

    const currentList = getCurrentCoaList(variant);

    const nextCoa: CoaEntry = {
      name: String(draft.name || "Not listed").trim(),
      date: String(draft.date || "").trim(),
      purity: String(draft.purity || "").trim(),
      imageUrl: String(draft.imageUrl || "").trim(),
    };

    const nextList = [nextCoa, ...currentList];

    const { data, error } = await supabase
      .from("product_variants")
      .update({ coa_list: nextList })
      .eq("id", variant.id)
      .select("*")
      .single();

    if (error) {
      alert(error.message);
      return;
    }

    setProductVariants((current) =>
      current.map((item) =>
        item.id === variant.id
          ? {
            ...item,
            coa_list: data.coa_list || nextList,
          }
          : item
      )
    );

    setVariantDrafts((current) => {
      const copy = { ...current };
      delete copy[variant.id];
      return copy;
    });

    setNewCoaDrafts((current) => {
      const copy = { ...current };
      delete copy[variant.id];
      return copy;
    });

    alert("COA added and saved.");
  }

  async function deleteCoaEntryFromVariant(
    variant: ProductVariant,
    indexToDelete: number
  ) {
    const shouldDelete = window.confirm("Delete this COA from the list?");

    if (!shouldDelete) return;

    const currentList = getCurrentCoaList(variant);
    const nextList = currentList.filter((_, index) => index !== indexToDelete);

    const { data, error } = await supabase
      .from("product_variants")
      .update({ coa_list: nextList })
      .eq("id", variant.id)
      .select("*")
      .single();

    if (error) {
      alert(error.message);
      return;
    }

    setProductVariants((current) =>
      current.map((item) =>
        item.id === variant.id
          ? {
            ...item,
            coa_list: data.coa_list || nextList,
          }
          : item
      )
    );

    setVariantDrafts((current) => {
      const copy = { ...current };
      delete copy[variant.id];
      return copy;
    });
  }

  function updateVariantDraft(
    variantId: string,
    updates: Partial<ProductVariant>
  ) {
    setVariantDrafts((current) => ({
      ...current,
      [variantId]: {
        ...current[variantId],
        ...updates,
      },
    }));
  }

  function openProductNameEditModal(productId: string, currentName: string) {
    setEditingProductNameId(productId);
    setProductNameDraft(currentName || "");
  }

  function closeProductNameEditModal() {
    setEditingProductNameId(null);
    setProductNameDraft("");
    setSavingProductName(false);
  }

  async function saveProductNameEdit() {
    const cleanName = productNameDraft.trim();

    if (!editingProductNameId) return;

    if (!cleanName) {
      alert("Product name is required.");
      return;
    }

    setSavingProductName(true);

    const { data, error } = await supabase
      .from("products")
      .update({ name: cleanName })
      .eq("id", editingProductNameId)
      .select("*")
      .single();

    if (error) {
      alert(error.message);
      setSavingProductName(false);
      return;
    }

    const updatedName = data?.name || cleanName;

    setAdminProducts((current) =>
      current.map((product) =>
        product.id === editingProductNameId
          ? {
            ...product,
            name: updatedName,
          }
          : product
      )
    );

    setProductVariants((current) =>
      current.map((variant) =>
        variant.product_id === editingProductNameId
          ? {
            ...variant,
            product_name: updatedName,
          }
          : variant
      )
    );

    closeProductNameEditModal();
  }

  async function updateProductButtonSetting(
    productId: string,
    field:
      | "show_protocol_button"
      | "show_coa_button"
      | "show_kit_button",
    value: boolean
  ) {
    const { error } = await supabase
      .from("products")
      .update({ [field]: value })
      .eq("id", productId);

    if (error) {
      alert(error.message);
      return;
    }

    setAdminProducts((current) =>
      current.map((product) =>
        product.id === productId
          ? {
            ...product,
            [field]: value,
          }
          : product
      )
    );
  }

  async function saveProductVariant(variantId: string) {
    const updates = variantDrafts[variantId];

    if (!updates || Object.keys(updates).length === 0) {
      return;
    }

    const { error } = await supabase
      .from("product_variants")
      .update(updates)
      .eq("id", variantId);

    if (error) {
      alert(error.message);
      return;
    }

    setProductVariants((current) =>
      current.map((variant) =>
        variant.id === variantId ? { ...variant, ...updates } : variant
      )
    );

    setVariantDrafts((current) => {
      const copy = { ...current };
      delete copy[variantId];
      return copy;
    });
  }

  async function createProduct() {
    if (!newProduct.name.trim()) {
      alert("Product name is required.");
      return;
    }

    const slug =
      newProduct.slug.trim() ||
      newProduct.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    const nextSortOrder = productVariants.length + 1;

    const { error } = await supabase.from("products").insert({
      name: newProduct.name.trim(),
      slug,
      category: newProduct.category.trim(),
      description: newProduct.description.trim(),
      active: true,
      show_kit_button: true,
      show_protocol_button: true,
      show_coa_button: true,
      sort_order: nextSortOrder,
    });

    if (error) {
      alert(error.message);
      return;
    }

    setNewProduct({
      name: "",
      slug: "",
      category: "Weight Loss",
      description: "",
    });

    setShowAddProduct(false);
    await loadData();
  }



  async function createVariant() {
    if (!newVariant.product_id) {
      alert("Select a product.");
      return;
    }

    if (!newVariant.product_code.trim()) {
      alert("Product code is required.");
      return;
    }

    if (!newVariant.label.trim()) {
      alert("Variant label is required.");
      return;
    }

    const { error } = await supabase.from("product_variants").insert({
      product_id: newVariant.product_id,
      product_code: newVariant.product_code.trim(),
      label: newVariant.label.trim(),
      image_url: "/placeholder.png",
      price_zone1: Number(newVariant.price_zone1 || 0),
      price_zone2: Number(newVariant.price_zone2 || 0),
      stock_quantity: Number(newVariant.stock_quantity || 0),
      cost_per_unit: Number(newVariant.cost_per_unit || 0),
      margin_notes: newVariant.margin_notes.trim(),
      low_stock_threshold: 5,
      active: true,
      visible_when_out_of_stock: true,
      theme_light: "bg-gray-50",
      theme_border: "border-gray-200",
      theme_text: "text-gray-700",
      kit_description: "",
      kit_items: [],
      protocol_image_url: "",
      coa_image_url: "",
      coa_list: [],
      sort_order: productVariants.length + 1,
    });

    if (error) {
      alert(error.message);
      return;
    }

    setNewVariant({
      product_id: "",
      product_code: "",
      label: "",
      price_zone1: 0,
      price_zone2: 0,
      stock_quantity: 0,
      cost_per_unit: 0,
      margin_notes: "",
    });

    setShowAddVariant(false);
    await loadData();
  }


  function toggleVariantExpanded(variantId: string) {
    setExpandedVariants((current) => ({
      ...current,
      [variantId]: !current[variantId],
    }));
  }



  async function deactivateVariant(variantId: string) {
    const confirmArchive = confirm(
      "Hide this variant from the shop? You can reactivate it later."
    );

    if (!confirmArchive) return;

    const { error } = await supabase
      .from("product_variants")
      .update({ active: false })
      .eq("id", variantId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadData();
  }



  function cancelProductVariantDraft(variantId: string) {
    setVariantDrafts((current) => {
      const copy = { ...current };
      delete copy[variantId];
      return copy;
    });
  }


  function getSellerInfo(sellerCode: string) {
    return sellers.find((seller) => seller.seller_code === sellerCode);
  }

  const totalSales = reportOrders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  );

  const unpaidSellerOrders = reportOrders.filter((order) => !order.seller_paid);

  const pendingOrders = reportOrders.filter(
    (order) => order.order_status === "pending" || !order.order_status
  );

  const paidOrders = reportOrders.filter(
    (order) => order.payment_status === "paid"
  );

  const lowStockItems = productVariants.filter(
    (item) => item.stock_quantity > 0 && item.stock_quantity <= item.low_stock_threshold
  );

  const outOfStockItems = productVariants.filter((item) => item.stock_quantity <= 0);

  const sellerSummaries = sellers.map((seller) => {
    const sellerOrders = reportOrders.filter(
      (order) => order.seller_code === seller.seller_code
    );

    const total_sales = sellerOrders.reduce(
      (sum, order) => sum + Number(order.total || 0),
      0
    );

    const unpaidOrders = sellerOrders.filter((order) => !order.seller_paid);

    return {
      seller_code: seller.seller_code,
      seller_name: seller.seller_name,
      commission_percent: Number(seller.commission_percent || 0),
      total_sales,
      estimated_commission:
        total_sales * (Number(seller.commission_percent || 0) / 100),
      orders_count: sellerOrders.length,
      unpaid_orders_count: unpaidOrders.length,
    };
  });

  function csvEscape(value: unknown) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
  }

  function parseShippingAddress(fullAddress: string | null | undefined) {
    const raw = String(fullAddress || "").trim();

    const fallback = {
      address1: raw,
      address2: "",
      city: "",
      state: "",
      zip: "",
      country: "United States",
    };

    if (!raw) return fallback;

    const parts = raw
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    let country = "United States";

    const lastPart = parts[parts.length - 1] || "";

    const hasCountry =
      /united states|united states of america|usa|u\.s\.a\.|us$/i.test(lastPart);

    const addressParts = hasCountry ? parts.slice(0, -1) : parts;

    if (hasCountry) {
      country = "United States";
    }

    let address1 = "";
    let address2 = "";
    let city = "";
    let state = "";
    let zip = "";

    // Format:
    // 50 Sidney Lane, Willingboro Township, NJ 08046, United States of America
    if (addressParts.length >= 3) {
      address1 = addressParts[0] || "";
      city = addressParts[addressParts.length - 2] || "";

      const stateZipPart = addressParts[addressParts.length - 1] || "";

      const stateZipMatch = stateZipPart.match(
        /^([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i
      );

      if (stateZipMatch) {
        state = stateZipMatch[1].toUpperCase();
        zip = stateZipMatch[2];

        if (addressParts.length > 3) {
          address2 = addressParts.slice(1, -2).join(", ");
        }

        return {
          address1,
          address2,
          city,
          state,
          zip,
          country,
        };
      }
    }

    // Format:
    // 50 Sidney Lane, Willingboro Township NJ 08046, United States
    if (addressParts.length >= 2) {
      address1 = addressParts[0] || "";

      const cityStateZipPart = addressParts[addressParts.length - 1] || "";

      const cityStateZipMatch = cityStateZipPart.match(
        /^(.+?)\s+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i
      );

      if (cityStateZipMatch) {
        city = cityStateZipMatch[1].trim();
        state = cityStateZipMatch[2].toUpperCase();
        zip = cityStateZipMatch[3];

        if (addressParts.length > 2) {
          address2 = addressParts.slice(1, -1).join(", ");
        }

        return {
          address1,
          address2,
          city,
          state,
          zip,
          country,
        };
      }
    }

    // Try to extract apartment/unit from Address 1
    const aptMatch = address1.match(
      /^(.*?)(?:\s+)(Apt|Apartment|Unit|Ste|Suite|#)\s*([A-Za-z0-9-]+)$/i
    );

    if (aptMatch) {
      address1 = aptMatch[1].trim();
      address2 = `${aptMatch[2]} ${aptMatch[3]}`.trim();
    }

    return {
      ...fallback,
      country,
    };
  }

  function formatCurrency(value: number) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  }

  function getMarginCostInputValue(variantId: string, cost: number) {
    return marginCostInputs[variantId] ?? Number(cost || 0).toFixed(2);
  }

  function updateMarginCostInput(variantId: string, value: string) {
    const cleanValue = value.replace(/[^0-9.]/g, "");

    setMarginCostInputs((current) => ({
      ...current,
      [variantId]: cleanValue,
    }));

    updateVariantDraft(variantId, {
      cost_per_unit: Number(cleanValue || 0),
    });
  }

  function formatMarginCostInput(variantId: string) {
    const rawValue = marginCostInputs[variantId];

    if (rawValue === undefined) return;

    const formattedValue = Number(rawValue || 0).toFixed(2);

    setMarginCostInputs((current) => ({
      ...current,
      [variantId]: formattedValue,
    }));

    updateVariantDraft(variantId, {
      cost_per_unit: Number(formattedValue),
    });
  }

  function formatPercent(value: number) {
    return `${Number(value || 0).toFixed(1)}%`;
  }

  const marginRows = productVariants.map((variant) => {
    const draft = variantDrafts[variant.id] || {};

    const cost = Number(draft.cost_per_unit ?? variant.cost_per_unit ?? 0);
    const price = Number(draft.price_zone1 ?? variant.price_zone1 ?? 0);
    const stock = Number(draft.stock_quantity ?? variant.stock_quantity ?? 0);

    const profitPerUnit = price - cost;
    const marginPercent = price > 0 ? (profitPerUnit / price) * 100 : 0;
    const inventoryCostValue = cost * stock;
    const potentialRevenue = price * stock;
    const potentialProfit = profitPerUnit * stock;

    return {
      variant,
      productName: variant.product_name || variant.product_code,
      dosage: variant.label || "",
      productCode: variant.product_code,
      cost,
      price,
      stock,
      profitPerUnit,
      marginPercent,
      inventoryCostValue,
      potentialRevenue,
      potentialProfit,
      notes: String(draft.margin_notes ?? variant.margin_notes ?? ""),
    };
  });


  function getMonthRange(period: string, customMonth: string) {
    const now = new Date();

    if (period === "all") {
      return null;
    }

    let year = now.getFullYear();
    let month = now.getMonth();

    if (period === "last-month") {
      month -= 1;

      if (month < 0) {
        month = 11;
        year -= 1;
      }
    }

    if (period === "custom") {
      const [customYear, customMonthNumber] = customMonth.split("-").map(Number);
      year = customYear;
      month = customMonthNumber - 1;
    }

    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 1);

    return { start, end };
  }

  function orderCountsForSales(order: Order) {
    const paymentStatus = String(order.payment_status || "").toLowerCase();
    const orderStatus = String(order.order_status || "").toLowerCase();

    return paymentStatus === "paid" && orderStatus !== "cancelled";
  }

  const selectedSalesRange = getMonthRange(salesPeriod, salesMonth);

  const salesOrders = reportOrders.filter((order) => {
    if (!orderCountsForSales(order)) return false;

    if (!selectedSalesRange) return true;

    const createdAt = new Date(order.created_at);

    return (
      createdAt >= selectedSalesRange.start &&
      createdAt < selectedSalesRange.end
    );
  });

  const promoOrders = salesOrders.filter((order) => order.promo_code && orderPromoSavings(order) > 0);
  const promoCodeOptions = Array.from(new Set(reportOrders
    .filter((order) => orderCountsForSales(order) && order.promo_code && orderPromoSavings(order) > 0)
    .map((order) => order.promo_code as string))).sort();
  const discountOrders = promoOrders.filter((order) => !discountCodeFilter || order.promo_code === discountCodeFilter);
  const totalDiscounts = discountOrders.reduce((sum, order) => sum + orderPromoSavings(order), 0);

  const productCostByCode = new Map(
    productVariants.map((variant) => [
      variant.product_code,
      Number(variant.cost_per_unit || 0),
    ])
  );

  const singleOrderBreakdown = useMemo(() => {
    if (!singleOrderSnapshot) return null;

    const items = singleOrderSnapshot.items || [];
    const lineAmounts = items.map((item) => Number(
      item.line_total ?? Number(item.price || 0) * Number(item.quantity || 0)
    ));
    const lineDiscounts = allocateOrderDiscount(
      lineAmounts,
      Number(singleOrderSnapshot.discount_amount || 0)
    );
    const lines = items.map((item, index) => {
      const quantity = Number(item.quantity || 0);
      const grossSales = lineAmounts[index] || 0;
      const discount = lineDiscounts[index] || 0;
      const netSales = Math.max(0, grossSales - discount);
      const cost = item.total_cost_at_sale != null
        ? Number(item.total_cost_at_sale)
        : item.cost_per_unit_at_sale != null
          ? Number(item.cost_per_unit_at_sale) * quantity
          : null;

      return {
        productCode: item.product_code || "",
        productName: item.name,
        quantity,
        unitPrice: Number(item.price || 0),
        grossSales,
        discount,
        netSales,
        cost,
        profit: cost == null ? null : netSales - cost,
      };
    });

    const productSubtotal = singleOrderSnapshot.subtotal == null
      ? lineAmounts.reduce((sum, amount) => sum + amount, 0)
      : Number(singleOrderSnapshot.subtotal || 0);
    const productDiscount = Number(singleOrderSnapshot.discount_amount || 0);
    const netProductSales = lines.reduce((sum, line) => sum + line.netSales, 0);
    const hasCompleteCostSnapshot = lines.length > 0 && lines.every((line) => line.cost != null);
    const productCost = hasCompleteCostSnapshot
      ? lines.reduce((sum, line) => sum + Number(line.cost || 0), 0)
      : null;
    const shippingFee = Number(singleOrderSnapshot.shipping_price || 0);
    const shippingDiscount = Number(singleOrderSnapshot.shipping_discount_amount || 0);

    return {
      lines,
      productSubtotal,
      productDiscount,
      netProductSales,
      shippingFee,
      shippingDiscount,
      shippingCharged: Math.max(0, shippingFee - shippingDiscount),
      orderTotal: Number(singleOrderSnapshot.total || 0),
      productCost,
      grossProductProfit: productCost == null ? null : netProductSales - productCost,
      hasCompleteCostSnapshot,
    };
  }, [singleOrderSnapshot]);

  const salesMap = new Map<
    string,
    {
      productCode: string;
      productName: string;
      quantitySold: number;
      revenue: number;
      cost: number;
      profit: number;
    }
  >();

  salesOrders.forEach((order) => {
    const items = order.items || [];
    const lineAmounts = items.map((item) => Number(item.line_total ?? Number(item.price || 0) * Number(item.quantity || 0)));
    const lineDiscounts = allocateOrderDiscount(lineAmounts, Number(order.discount_amount || 0));
    items.forEach((item, index) => {
      const productCode = item.product_code || item.name;
      const quantity = Number(item.quantity || 0);
      const grossRevenue = lineAmounts[index];
      const revenue = grossRevenue - lineDiscounts[index];

      const fallbackCostPerUnit = productCostByCode.get(productCode) || 0;
      const cost = Number(
        item.total_cost_at_sale ??
        Number(item.cost_per_unit_at_sale ?? fallbackCostPerUnit) * quantity
      );

      const profit = Number(item.total_profit_at_sale ?? grossRevenue - cost) - lineDiscounts[index];

      const existing = salesMap.get(productCode) || {
        productCode,
        productName: item.name,
        quantitySold: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };

      existing.quantitySold += quantity;
      existing.revenue += revenue;
      existing.cost += cost;
      existing.profit += profit;

      salesMap.set(productCode, existing);
    });
  });

  const salesRows = Array.from(salesMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  const salesSummary = {
    ordersCount: salesOrders.length,
    unitsSold: salesRows.reduce((sum, row) => sum + row.quantitySold, 0),
    revenue: salesRows.reduce((sum, row) => sum + row.revenue, 0),
    cost: salesRows.reduce((sum, row) => sum + row.cost, 0),
    profit: salesRows.reduce((sum, row) => sum + row.profit, 0),
  };

  const salesAverageMargin =
    salesSummary.revenue > 0
      ? (salesSummary.profit / salesSummary.revenue) * 100
      : 0;



  const marginSummary = {
    totalInventoryCost: marginRows.reduce(
      (sum, row) => sum + row.inventoryCostValue,
      0
    ),
    totalPotentialRevenue: marginRows.reduce(
      (sum, row) => sum + row.potentialRevenue,
      0
    ),
    totalPotentialProfit: marginRows.reduce(
      (sum, row) => sum + row.potentialProfit,
      0
    ),
    totalUnits: marginRows.reduce((sum, row) => sum + row.stock, 0),
    averageMargin:
      marginRows.length > 0
        ? marginRows.reduce((sum, row) => sum + row.marginPercent, 0) /
        marginRows.length
        : 0,
    lowStockCount: marginRows.filter(
      (row) =>
        row.stock > 0 &&
        row.stock <= Number(row.variant.low_stock_threshold || 0)
    ).length,
  };

  function exportSalesPerformanceCsv() {
    const headers = [
      "Product",
      "Product Code",
      "Units Sold",
      "Revenue",
      "Cost",
      "Profit",
      "Margin %",
    ];

    const rows = salesRows.map((row) => {
      const margin = row.revenue > 0 ? (row.profit / row.revenue) * 100 : 0;

      return [
        row.productName,
        row.productCode,
        row.quantitySold,
        row.revenue.toFixed(2),
        row.cost.toFixed(2),
        row.profit.toFixed(2),
        margin.toFixed(2),
      ];
    });

    downloadReportCsv("sales-performance", headers, rows);
  }

  async function findSingleOrderSnapshot() {
    const orderIdentifier = singleOrderSearch.trim().replace(/^#/, "").toUpperCase();
    if (!/^[A-Z0-9-]{4,40}$/.test(orderIdentifier)) {
      setSingleOrderError("Enter a valid order number or full order ID.");
      setSingleOrderSnapshot(null);
      return;
    }

    setSingleOrderLoading(true);
    setSingleOrderError("");
    setSingleOrderSnapshot(null);

    try {
      const { data: numberMatch, error: numberError } = await supabase
        .from("orders")
        .select("*")
        .eq("order_number", orderIdentifier)
        .limit(1)
        .maybeSingle();

      if (numberError) throw numberError;

      let foundOrder = numberMatch as Order | null;
      const isFullOrderId = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i.test(orderIdentifier);

      if (!foundOrder && isFullOrderId) {
        const { data: idMatch, error: idError } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderIdentifier)
          .maybeSingle();

        if (idError) throw idError;
        foundOrder = idMatch as Order | null;
      }

      // Order cards show the first 8 UUID characters when no order_number was
      // saved. Search the matching UUID range so that displayed fallback works too.
      if (!foundOrder && /^[0-9A-F]{8}$/i.test(orderIdentifier)) {
        const { data: prefixMatch, error: prefixError } = await supabase
          .from("orders")
          .select("*")
          .gte("id", `${orderIdentifier}-0000-0000-0000-000000000000`)
          .lte("id", `${orderIdentifier}-ffff-ffff-ffff-ffffffffffff`)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (prefixError) throw prefixError;
        foundOrder = prefixMatch as Order | null;
      }

      if (!foundOrder) {
        setSingleOrderError("No order found. Check the order number and try again.");
        return;
      }

      setSingleOrderSnapshot(foundOrder);
    } catch (error) {
      setSingleOrderError(error instanceof Error ? error.message : "Could not load that order.");
    } finally {
      setSingleOrderLoading(false);
    }
  }

  function exportSingleOrderSnapshotCsv() {
    if (!singleOrderSnapshot || !singleOrderBreakdown) return;

    const orderNumber = singleOrderSnapshot.order_number || singleOrderSnapshot.id.slice(0, 8).toUpperCase();
    const costLabel = singleOrderBreakdown.hasCompleteCostSnapshot
      ? formatCurrency(Number(singleOrderBreakdown.productCost))
      : "Unavailable — cost-at-sale data is incomplete";
    const profitLabel = singleOrderBreakdown.grossProductProfit == null
      ? "Unavailable — cost-at-sale data is incomplete"
      : formatCurrency(singleOrderBreakdown.grossProductProfit);
    const date = new Date(singleOrderSnapshot.created_at);
    const summaryRows: (string | number)[][] = [
      ["Order Number", orderNumber],
      ["Order Date", Number.isNaN(date.getTime()) ? singleOrderSnapshot.created_at : date.toISOString()],
      ["Payment Status", singleOrderSnapshot.payment_status || "pending"],
      ["Order Status", singleOrderSnapshot.order_status || "pending"],
      ["Customer Name", singleOrderSnapshot.customer_name],
      ["Customer Email", singleOrderSnapshot.customer_email],
      ["Customer Phone", singleOrderSnapshot.customer_phone],
      ["Shipping Address", singleOrderSnapshot.customer_address],
      ["Product Subtotal Before Discount", singleOrderBreakdown.productSubtotal.toFixed(2)],
      ["Product Discount", singleOrderBreakdown.productDiscount.toFixed(2)],
      ["Net Product Sales", singleOrderBreakdown.netProductSales.toFixed(2)],
      ["Shipping Fee Before Discount", singleOrderBreakdown.shippingFee.toFixed(2)],
      ["Shipping Discount", singleOrderBreakdown.shippingDiscount.toFixed(2)],
      ["Shipping Charged", singleOrderBreakdown.shippingCharged.toFixed(2)],
      ["Order Total", singleOrderBreakdown.orderTotal.toFixed(2)],
      ["Product Cost at Sale", costLabel],
      ["Gross Product Profit at Sale", profitLabel],
      ["Profit Definition", "Net product sales minus saved product cost at sale; excludes shipping and other business expenses."],
    ];
    const headers = [
      "Line",
      "Product",
      "Product Code",
      "Quantity",
      "Unit Price",
      "Product Amount Before Discount",
      "Allocated Product Discount",
      "Net Product Sales",
      "Product Cost at Sale",
      "Gross Product Profit at Sale",
    ];
    const rows = singleOrderBreakdown.lines.map((line, index) => [
      index + 1,
      line.productName,
      line.productCode,
      line.quantity,
      line.unitPrice.toFixed(2),
      line.grossSales.toFixed(2),
      line.discount.toFixed(2),
      line.netSales.toFixed(2),
      line.cost == null ? "" : line.cost.toFixed(2),
      line.profit == null ? "" : line.profit.toFixed(2),
    ]);

    const safeOrderNumber = orderNumber.replace(/[^a-z0-9_-]/gi, "-");
    downloadReportCsv(`single-order-${safeOrderNumber}`, headers, rows, summaryRows);
  }

  async function exportOrderDetailsCsv() {
    setOrderDetailsExporting(true);

    try {
      if (salesPeriod === "custom" && !salesMonth) {
        throw new Error("Select a month before exporting the order report.");
      }

      if (selectedSalesRange && (
        !Number.isFinite(selectedSalesRange.start.getTime()) ||
        !Number.isFinite(selectedSalesRange.end.getTime())
      )) {
        throw new Error("The selected reporting period is not valid.");
      }

      const pageSize = 1000;
      const exportOrders: Order[] = [];
      let page = 0;

      // Keep this export in sync with the date range selected for Sales Performance.
      while (true) {
        const from = page * pageSize;
        let query = supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false });

        if (selectedSalesRange) {
          query = query
            .gte("created_at", selectedSalesRange.start.toISOString())
            .lt("created_at", selectedSalesRange.end.toISOString());
        }

        const { data, error } = await query.range(from, from + pageSize - 1);

        if (error) throw error;

        const pageOrders = (data || []) as Order[];
        exportOrders.push(...pageOrders);
        if (pageOrders.length < pageSize) break;
        page += 1;
      }

      const eligibleOrders = exportOrders.filter(orderCountsForSales);
      const totalSales = eligibleOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
      const totalDiscounts = eligibleOrders.reduce((sum, order) => sum + orderPromoSavings(order), 0);
      const orderCosts = new Map<string, { cost: number; complete: boolean }>();

      const productCostAtSale = (order: Order) => {
        const items = order.items || [];
        const hasCompleteSnapshot = items.length > 0 && items.every((item) =>
          item.total_cost_at_sale != null || item.cost_per_unit_at_sale != null
        );
        const cost = items.reduce((sum, item) => sum + Number(
          item.total_cost_at_sale ??
          (item.cost_per_unit_at_sale == null
            ? 0
            : Number(item.cost_per_unit_at_sale) * Number(item.quantity || 0))
        ), 0);

        return { cost, complete: hasCompleteSnapshot };
      };

      for (const order of exportOrders) orderCosts.set(order.id, productCostAtSale(order));

      const eligibleOrdersWithCost = eligibleOrders.filter((order) => orderCosts.get(order.id)?.complete);
      const totalProductCost = eligibleOrdersWithCost.reduce(
        (sum, order) => sum + Number(orderCosts.get(order.id)?.cost || 0),
        0
      );
      const formatReportDate = (date: Date) => new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
      const selectedDateLabel = selectedSalesRange
        ? `${formatReportDate(selectedSalesRange.start)} – ${formatReportDate(new Date(selectedSalesRange.end.getTime() - 1))} (ET)`
        : "All time";

      const summaryRows: (string | number)[][] = [
        ["Report", "Order & Customer Details"],
        ["Selected Date Range", selectedDateLabel],
        ["Orders in Date Range", exportOrders.length],
        ["Paid, Non-Cancelled Orders", eligibleOrders.length],
        ["Total Paid Order Amount", totalSales.toFixed(2)],
        ["Average Paid Order Amount", eligibleOrders.length ? (totalSales / eligibleOrders.length).toFixed(2) : "0.00"],
        ["Total Discounts on Paid Orders", totalDiscounts.toFixed(2)],
        ["Average Discount per Paid Order", eligibleOrders.length ? (totalDiscounts / eligibleOrders.length).toFixed(2) : "0.00"],
        ["Product Cost Total (orders with cost snapshots)", totalProductCost.toFixed(2)],
        ["Paid Orders with Cost Snapshots", eligibleOrdersWithCost.length],
      ];

      const headers = [
        "Order Date",
        "Order Month (Eastern Time)",
        "Order Number",
        "Customer Name",
        "Customer Email",
        "Customer Phone",
        "Address Line 1",
        "Address Line 2",
        "City",
        "State",
        "ZIP Code",
        "Country",
        "Items",
        "Payment Status",
        "Order Status",
        "Sales Eligible",
        "Product Subtotal Before Discount",
        "Product Discount",
        "Product Subtotal After Discount",
        "Shipping Fee Before Discount",
        "Shipping Discount",
        "Shipping Charged",
        "Order Total",
        "Product Cost at Sale",
        "Gross Product Profit at Sale",
        "Promo Code",
      ];

      const rows = exportOrders.map((order) => {
        const orderDate = new Date(order.created_at);
        const address = parseShippingAddress(order.customer_address);
        const productSubtotal = order.subtotal == null
          ? (order.items || []).reduce(
            (sum, item) => sum + Number(item.line_total ?? Number(item.price || 0) * Number(item.quantity || 0)),
            0
          )
          : Number(order.subtotal || 0);
        const productDiscount = Number(order.discount_amount || 0);
        const shippingFee = Number(order.shipping_price || 0);
        const shippingDiscount = Number(order.shipping_discount_amount || 0);
        const items = (order.items || [])
          .map((item) => `${item.quantity}x ${item.name}`)
          .join(" | ");
        const costSnapshot = orderCosts.get(order.id);
        const netProductSubtotal = Math.max(0, productSubtotal - productDiscount);

        return [
          Number.isNaN(orderDate.getTime()) ? order.created_at : orderDate.toISOString(),
          Number.isNaN(orderDate.getTime())
            ? ""
            : new Intl.DateTimeFormat("en-CA", {
              timeZone: "America/New_York",
              year: "numeric",
              month: "2-digit",
            }).format(orderDate),
          order.order_number || order.id.slice(0, 8).toUpperCase(),
          order.customer_name,
          order.customer_email,
          order.customer_phone,
          address.address1,
          address.address2,
          address.city,
          address.state,
          address.zip,
          address.country,
          items,
          order.payment_status || "pending",
          order.order_status || "pending",
          orderCountsForSales(order) ? "Yes" : "No",
          productSubtotal.toFixed(2),
          productDiscount.toFixed(2),
          Math.max(0, productSubtotal - productDiscount).toFixed(2),
          shippingFee.toFixed(2),
          shippingDiscount.toFixed(2),
          Math.max(0, shippingFee - shippingDiscount).toFixed(2),
          Number(order.total || 0).toFixed(2),
          costSnapshot?.complete ? costSnapshot.cost.toFixed(2) : "",
          costSnapshot?.complete ? (netProductSubtotal - costSnapshot.cost).toFixed(2) : "",
          order.promo_code || "",
        ];
      });

      downloadReportCsv("order-customer-details", headers, rows, summaryRows);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not export order details.");
    } finally {
      setOrderDetailsExporting(false);
    }
  }

  function exportDiscountsCsv() {
    const rows = discountOrders.map((order) => [
      `#${order.order_number || order.id.slice(0, 8).toUpperCase()}`,
      order.created_at,
      order.promo_code || "",
      orderPromoSavings(order).toFixed(2),
      Number(order.discount_amount || 0).toFixed(2),
      Number(order.shipping_discount_amount || 0).toFixed(2),
    ]);
    downloadReportCsv("promo-discounts", ["Order", "Order Date", "Promo Code", "Total Discount", "Merchandise Discount", "Shipping Discount"], rows);
  }

  function downloadReportCsv(
    report: string,
    headers: string[],
    rows: (string | number)[][],
    summaryRows: (string | number)[][] = []
  ) {
    const csvRows: (string | number)[][] = summaryRows.length
      ? [["Report Summary", ""], ...summaryRows, [], headers, ...rows]
      : [headers, ...rows];
    const csvContent = csvRows
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `ae-elixir-${report}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
  }

  async function exportShippingCsv() {
    let query = supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);

    if (orderStatusFilter !== "all") {
      query = query.eq("order_status", orderStatusFilter);
    }

    if (paymentStatusFilter !== "all") {
      query = query.eq("payment_status", paymentStatusFilter);
    }

    const cleanSearch = orderSearch.trim();

    if (cleanSearch) {
      const safeSearch = cleanSearch.replace(/[,%]/g, "");

      query = query.or(
        `customer_name.ilike.%${safeSearch}%,customer_email.ilike.%${safeSearch}%,customer_phone.ilike.%${safeSearch}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      alert(error.message);
      return;
    }

    const exportOrders = data || [];

    if (exportOrders.length === 0) {
      alert("No orders found for the selected filters.");
      return;
    }

    const headers = [
      "Email",
      "Name",
      "Company",
      "Address",
      "Address Line 2",
      "City",
      "State",
      "Zipcode",
      "Country",
      "Order ID",
      "Product Sales",
      "S&H",
      "Order Items",
      "Pounds",
      "Length",
      "Width",
      "Height",
    ];

    const rows = exportOrders.map((order: Order) => {
      const orderNumber =
        order.order_number || order.id.slice(0, 8).toUpperCase();

      const itemsSummary = (order.items || [])
        .map((item) => `${item.quantity}x ${item.name}`)
        .join(" | ");

      const parsedAddress = parseShippingAddress(order.customer_address);

      return [
        order.customer_email,
        order.customer_name,
        "",
        parsedAddress.address1,
        parsedAddress.address2,
        parsedAddress.city,
        parsedAddress.state,
        parsedAddress.zip,
        "US",
        orderNumber,
        Math.max(0, Number(order.subtotal ?? (order.items || []).reduce(
          (sum, item) => sum + Number(item.line_total ?? Number(item.price || 0) * Number(item.quantity || 0)),
          0
        )) - Number(order.discount_amount || 0)).toFixed(2),
        Math.max(0, Number(order.shipping_price || 0) - Number(order.shipping_discount_amount || 0)).toFixed(2),
        itemsSummary,
        "",
        "",
        "",
        "",
      ];
    });

    const csvContent = [headers, ...rows]
      .map((row) => row.map(csvEscape).join(","))
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `ae-elixir-shipping-orders-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
  }

  function exportMarginsCsv() {
    const headers = [
      "Product",
      "Dosage",
      "Product Code",
      "Stock Quantity",
      "Cost",
      "Price",
      "Profit Per Unit",
      "Margin %",
      "Inventory Cost Value",
      "Potential Revenue",
      "Potential Profit",
      "Notes",
    ];

    const rows = marginRows.map((row) => [
      row.productName,
      row.dosage,
      row.productCode,
      row.stock,
      row.cost.toFixed(2),
      row.price.toFixed(2),
      row.profitPerUnit.toFixed(2),
      row.marginPercent.toFixed(2),
      row.inventoryCostValue.toFixed(2),
      row.potentialRevenue.toFixed(2),
      row.potentialProfit.toFixed(2),
      row.notes,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `ae-elixir-margins-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
  }

  const tabs: {
    id: TabName;
    label: string;
    icon: React.ReactNode;
  }[] = [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: <DashboardIcon />,
      },
      {
        id: "orders",
        label: "Orders",
        icon: <OrdersIcon />,
      },
      {
        id: "products",
        label: "Products",
        icon: <InventoryIcon />,
      },
      {id: "ads", label: "Ads / Banners", icon: <SettingsIcon />},
      ...(REFERRALS_ENABLED ? [{ id: "referrals" as const, label: "Referrals", icon: <AffiliatesIcon /> }] : []),
      ...(PROMOTIONS_ENABLED ? [{ id: "promo-codes" as const, label: "Promo Codes", icon: <PriceTagIcon /> }] : []),
      {
        id: "settings",
        label: "Settings",
        icon: <SettingsIcon />,
      },
      {
        id: "payments",
        label: "Payments",
        icon: <PaymentsIcon />,
      },
      {
        id: "inventory-margins",
        label: "Margins & Inventory",
        icon: <MarginsIcon />,
      },
    ];

  if (!loggedIn) {
    return (
      <div className="flex min-h-[calc(100dvh-220px)] flex-col bg-gray-50 text-black">
        <SiteHeader />
        <div className="flex flex-1 items-center justify-center px-5 py-8">
        <div className="w-full max-w-sm rounded-[24px] border border-[#E6E0D8] bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-col items-center text-center">
            <img
              src="/logo-icon.png"
              alt="AE Elixir"
              className="mb-3 h-16 w-16 object-contain"
            />

            <h1 className="text-2xl font-bold text-[#5F554C]">
              Master Admin
            </h1>

            <p className="mt-1 text-sm text-[#6F655C]">
              Enter master password to continue.
            </p>
          </div>

          <input
            type="password"
            placeholder="Master Password"
            className="mb-4 w-full rounded-xl border border-[#D8D1C8] bg-white p-3 text-black outline-none transition focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleLogin();
              }
            }}
          />

          <button
            onClick={handleLogin}
            disabled={loginPending}
            className="w-full rounded-full bg-[#A79B8E] py-3 font-semibold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
          >
            {loginPending ? "Signing in…" : "Login"}
          </button>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-black">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl px-5 py-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-gray-500">Master Portal</p>
            <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          </div>
          <button onClick={handleLogout} className="rounded-full border border-[#D8D1C8] bg-white px-4 py-2 text-sm font-semibold text-[#5F554C] shadow-sm">Sign out</button>
        </div>

        <div className="mb-6 border-b border-[#E6E0D8] pb-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-sm font-semibold shadow-sm transition-all active:scale-95 ${activeTab === tab.id
                  ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                  : "border-[#D8D1C8] bg-white text-[#5F554C] hover:bg-[#F6F3EF] hover:text-[#A79B8E]"
                  }`}
              >
                {tab.icon}
                <span className="text-xs sm:text-sm">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {activeTab === "ads" && <AdsManager />}
        {REFERRALS_ENABLED && activeTab === "referrals" && <ReferrersManager />}
        {PROMOTIONS_ENABLED && (
          <div hidden={activeTab !== "promo-codes"}>
            <PromoCodesManager />
          </div>
        )}

        {activeTab === "dashboard" && (
          <div className="space-y-5">
            <SalesChart orders={reportOrders} />

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">Total Orders</p>
                <p className="text-2xl font-bold">{reportOrders.length}</p>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">Total Sales</p>
                <p className="text-2xl font-bold">${totalSales.toFixed(2)}</p>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">Pending Orders</p>
                <p className="text-2xl font-bold">{pendingOrders.length}</p>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">Paid Orders</p>
                <p className="text-2xl font-bold">{paidOrders.length}</p>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">Low Stock</p>
                <p className="text-2xl font-bold text-orange-600">{lowStockItems.length}</p>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">Out of Stock</p>
                <p className="text-2xl font-bold text-red-600">{outOfStockItems.length}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Recent Orders</h2>

              {orders.length === 0 ? (
                <p className="text-sm text-gray-500">No orders yet.</p>
              ) : (
                <div className="space-y-3">
                  {orders.slice(0, 5).map((order) => (
                    <div
                      key={order.id}
                      className="flex justify-between border-b pb-3 text-sm last:border-b-0"
                    >
                      <div>
                        <p className="font-bold">#{order.id.slice(0, 8).toUpperCase()}</p>
                        <p className="text-xs text-gray-500">
                          {order.customer_name}
                        </p>
                      </div>
                      <p className="font-bold">${Number(order.total).toFixed(2)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "orders" && (
          <div className="space-y-4">
            {/* Order Filters */}
            <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
              <div className="mb-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                  Order Filters
                </p>

                <h2 className="mt-1 text-xl font-bold text-[#5F554C]">
                  Orders
                </h2>

                <p className="mt-1 text-sm leading-6 text-[#6F655C]">
                  Showing 10 orders at a time. Use filters to quickly find orders by
                  status, payment status, customer name, email, or phone.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      loadOrders({
                        page: 0,
                        append: false,
                        search: orderSearch,
                      });
                    }
                  }}
                  placeholder="Search customer, email, or phone"
                  className="rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-semibold text-[#5F554C] outline-none transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20 sm:col-span-2"
                />

                <select
                  value={orderStatusFilter}
                  onChange={(e) => {
                    const value = e.target.value;
                    setOrderStatusFilter(value);
                    loadOrders({
                      page: 0,
                      append: false,
                      orderStatus: value,
                    });
                  }}
                  className="rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold text-[#5F554C] outline-none transition focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                >
                  <option value="all">All Orders</option>
                  <option value="pending">Order Pending</option>
                  <option value="processing">Processing</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <select
                  value={paymentStatusFilter}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPaymentStatusFilter(value);
                    loadOrders({
                      page: 0,
                      append: false,
                      paymentStatus: value,
                    });
                  }}
                  className="rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold text-[#5F554C] outline-none transition focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                >
                  <option value="all">All Payments</option>
                  <option value="pending">Payment Pending</option>
                  <option value="paid">Paid</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                <button
                  type="button"
                  onClick={() =>
                    loadOrders({
                      page: 0,
                      append: false,
                    })
                  }
                  className="rounded-full bg-[#A79B8E] px-4 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
                >
                  Search
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderSearch("");
                    setOrderStatusFilter("all");
                    setPaymentStatusFilter("all");

                    loadOrders({
                      page: 0,
                      append: false,
                      search: "",
                      orderStatus: "all",
                      paymentStatus: "all",
                    });
                  }}
                  className="rounded-full border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                >
                  Reset
                </button>

                <button
                  type="button"
                  onClick={exportShippingCsv}
                  className="col-span-2 rounded-full border border-[#A79B8E] bg-[#F8F5F1] px-4 py-3 text-sm font-bold text-[#7F756B] shadow-sm transition-all hover:bg-[#EFE8E1] active:scale-95 sm:col-span-1"
                >
                  Export Shipping CSV
                </button>


              </div>
              <p className="mt-3 text-xs leading-5 text-[#8F8276]">
                Tip: filter by Paid + Pending or Processing before exporting orders for
                shipping labels.
              </p>
            </div>



            {orders.length === 0 && !ordersLoading && (
              <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 text-center text-sm text-[#6F655C] shadow-sm">
                No orders found.
              </div>
            )}

            {orders.map((order) => {
              const orderNumber = order.id.slice(0, 8).toUpperCase();

              const currentOrderStatus = String(
                orderDrafts[order.id]?.order_status ??
                order.order_status ??
                "pending"
              ).toLowerCase();

              const isCancelledOrder = currentOrderStatus === "cancelled";

              return (
                <div
                  key={order.id}
                  className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm"
                >
                  <div className="mb-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="mb-1 flex items-center gap-2">
                        <p className="text-xl font-bold text-[#1F1A17]">
                          #{orderNumber}
                        </p>

                        <button
                          type="button"
                          onClick={() => openOrderEditModal(order)}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D8D1C8] bg-[#F8F5F1] text-[#A79B8E] shadow-sm transition-all hover:bg-[#EFE8E1] active:scale-95"
                          aria-label="Edit order details"
                        >
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L17.5 5.5a2.1 2.1 0 0 0-3 0L4 16v4Z"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M13.5 6.5l4 4"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                            />
                          </svg>
                        </button>
                      </div>

                      <p className="mt-0.5 text-xs text-[#8F8276]">
                        {new Date(order.created_at).toLocaleString()}
                      </p>

                      <div className="mt-2 flex flex-wrap gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(
                            order.order_status
                          )}`}
                        >
                          Order: {order.order_status || "pending"}
                        </span>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(
                            order.payment_status
                          )}`}
                        >
                          Payment: {order.payment_status || "pending"}
                        </span>
                      </div>
                    </div>

                    <p className="shrink-0 text-lg font-bold text-[#1F1A17]">
                      ${Number(order.total).toFixed(2)}
                    </p>
                  </div>

                  <UnpaidOrderCountdown
                    createdAt={order.created_at}
                    dueAt={order.payment_due_at}
                    reminderSentAt={order.payment_reminder_sent_at}
                    paymentStatus={order.payment_status}
                    orderStatus={order.order_status}
                    compact
                  />

                  <div className="mb-3 text-sm leading-6 text-[#6F655C]">
                    <p>
                      <b className="text-[#5F554C]">Customer:</b>{" "}
                      {order.customer_name}
                    </p>

                    <p>
                      <b className="text-[#5F554C]">Email:</b>{" "}
                      {order.customer_email}
                    </p>

                    <p>
                      <b className="text-[#5F554C]">Phone:</b>{" "}
                      {order.customer_phone}
                    </p>

                    <p>
                      <b className="text-[#5F554C]">Address:</b>{" "}
                      {order.customer_address}
                    </p>

                    <p>
                      <b className="text-[#5F554C]">Payment Method:</b>{" "}
                      {order.payment_method}
                    </p>

                    <p>
                      <b className="text-[#5F554C]">Shipping:</b>{" "}
                      {order.shipping_label || "Not selected"}
                      {Number(order.shipping_price || 0) > 0
                        ? ` · ${formatCurrency(Number(order.shipping_price || 0))}`
                        : ""}
                    </p>
                    {orderPromoSavings(order) > 0 && <p className="text-green-700">
                      <b>{promotionSavingsLabel(Number(order.discount_amount || 0), Number(order.shipping_discount_amount || 0))}:</b> {order.promo_code} · −{formatCurrency(orderPromoSavings(order))}
                    </p>}
                  </div>

                  <div className="mb-4 rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-3">
                    {order.items?.map((item) => (
                      <p key={item.id} className="text-sm text-[#6F655C]">
                        {item.quantity}x {item.name}
                      </p>
                    ))}
                  </div>

                  <div className="space-y-3">
                    <select
                      disabled={isCancelledOrder}
                      className={`w-full rounded-xl border border-[#D8D1C8] p-3 text-sm font-semibold ${isCancelledOrder
                        ? "cursor-not-allowed bg-gray-100 text-gray-400"
                        : "bg-white text-[#5F554C]"
                        }`}
                      value={
                        orderDrafts[order.id]?.order_status ??
                        order.order_status ??
                        "pending"
                      }
                      onChange={(e) =>
                        updateOrderDraft(order.id, {
                          order_status: e.target.value,
                        })
                      }
                    >
                      <option value="pending">Order Pending</option>
                      <option value="processing">Processing</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    <select
                      className="w-full rounded-xl border border-[#D8D1C8] bg-white p-3 text-sm font-semibold text-[#5F554C]"
                      value={
                        orderDrafts[order.id]?.payment_status ??
                        order.payment_status ??
                        "pending"
                      }
                      onChange={(e) =>
                        updateOrderDraft(order.id, {
                          payment_status: e.target.value,
                        })
                      }
                    >
                      <option value="pending">Payment Pending</option>
                      <option value="paid">Paid</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="refunded">Refunded</option>
                    </select>

                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_112px] gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
                      <input
                        disabled={isCancelledOrder}
                        aria-label="Tracking number"
                        className={`min-w-0 w-full rounded-xl border border-[#D8D1C8] p-3 text-sm font-semibold ${isCancelledOrder
                          ? "cursor-not-allowed bg-gray-100 text-gray-400"
                          : "bg-white text-[#5F554C]"
                          }`}
                        placeholder="Tracking Number"
                        value={
                          orderDrafts[order.id]?.tracking_number !== undefined
                            ? orderDrafts[order.id]?.tracking_number || ""
                            : order.tracking_number || ""
                        }
                        onChange={(e) => {
                          const nextNumber = e.target.value;
                          updateOrderDraft(order.id, {
                            tracking_number: nextNumber,
                            // A new number should not inherit the previous carrier.
                            tracking_carrier: nextNumber
                              ? detectTrackingCarrier(nextNumber)
                              : null,
                          });
                        }}
                      />
                      <select
                        disabled={isCancelledOrder}
                        aria-label="Tracking carrier"
                        value={getTrackingCarrier(
                          orderDrafts[order.id]?.tracking_number !== undefined
                            ? orderDrafts[order.id]?.tracking_number || ""
                            : order.tracking_number || "",
                          orderDrafts[order.id]?.tracking_carrier !== undefined
                            ? orderDrafts[order.id]?.tracking_carrier
                            : order.tracking_carrier
                        ) || ""}
                        onChange={(e) =>
                          updateOrderDraft(order.id, {
                            tracking_carrier: (e.target.value || null) as "ups" | "usps" | null,
                          })
                        }
                        className={`min-w-0 w-full rounded-xl border border-[#D8D1C8] p-3 text-sm font-semibold ${isCancelledOrder
                          ? "cursor-not-allowed bg-gray-100 text-gray-400"
                          : "bg-white text-[#5F554C]"
                          }`}
                      >
                        <option value="">Carrier</option>
                        <option value="ups">UPS</option>
                        <option value="usps">USPS</option>
                      </select>
                    </div>
                    {order.tracking_number && getTrackingUrl(order.tracking_number, order.tracking_carrier) && (
                      <a
                        href={getTrackingUrl(order.tracking_number, order.tracking_carrier)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block w-fit text-xs font-semibold text-[#A79B8E] underline underline-offset-2"
                      >
                        View saved tracking with {getTrackingCarrier(order.tracking_number, order.tracking_carrier)?.toUpperCase()}
                      </a>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        onClick={() => saveOrder(order.id)}
                        disabled={!orderDrafts[order.id]}
                        className={`rounded-xl px-4 py-3 text-sm font-semibold ${orderDrafts[order.id]
                          ? "border border-green-200 bg-green-50 text-green-700"
                          : "border border-gray-200 bg-gray-50 text-gray-400"
                          }`}
                      >
                        Save Order
                      </button>

                      <button
                        onClick={() =>
                          setOrderDrafts((current) => {
                            const copy = { ...current };
                            delete copy[order.id];
                            return copy;
                          })
                        }
                        disabled={!orderDrafts[order.id]}
                        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600 disabled:opacity-50"
                      >
                        Cancel
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenEmailMenuOrderId((current) =>
                              current === order.id ? null : order.id
                            )
                          }
                          className="rounded-xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                        >
                          Resend Email ▾
                        </button>

                        {openEmailMenuOrderId === order.id && (
                          <div className="absolute right-0 top-full z-50 mt-2 w-[calc(100vw-3rem)] max-w-[20rem] overflow-hidden rounded-2xl border border-[#E6E0D8] bg-white shadow-xl sm:w-80">
                            <button
                              type="button"
                              onClick={() => resendNewOrderEmail(order)}
                              disabled={emailSendingKey === `${order.id}-new-order`}
                              className="flex w-full items-start gap-3 border-b border-[#EFEAE4] px-4 py-3 text-left text-sm transition hover:bg-[#F8F5F1] disabled:opacity-60"
                            >
                              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F8F5F1] text-[#A79B8E]">
                                ✉️
                              </span>

                              <span>
                                <span className="block font-bold text-[#5F554C]">
                                  {emailSendingKey === `${order.id}-new-order`
                                    ? "Sending..."
                                    : "Resend New Order Email"}
                                </span>

                                <span className="mt-1 block text-xs leading-5 text-[#8F8276]">
                                  Sends the original order confirmation to the current customer email.
                                </span>
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => resendTrackingEmail(order)}
                              disabled={
                                !String(
                                  orderDrafts[order.id]?.tracking_number ??
                                  order.tracking_number ??
                                  ""
                                ).trim() || emailSendingKey === `${order.id}-tracking`
                              }
                              className="flex w-full items-start gap-3 px-4 py-3 text-left text-sm transition hover:bg-[#F8F5F1] disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-50"
                            >
                              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F8F5F1] text-[#A79B8E]">
                                📦
                              </span>

                              <span>
                                <span className="block font-bold text-[#5F554C]">
                                  {emailSendingKey === `${order.id}-tracking`
                                    ? "Sending..."
                                    : "Resend Tracking Email"}
                                </span>

                                <span className="mt-1 block text-xs leading-5 text-[#8F8276]">
                                  Requires a tracking number before sending.
                                </span>
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {ordersHasMore && (
              <button
                type="button"
                onClick={() =>
                  loadOrders({
                    page: orderPage + 1,
                    append: true,
                  })
                }
                disabled={ordersLoading}
                className="w-full rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95 disabled:opacity-50"
              >
                {ordersLoading ? "Loading..." : "Load 10 More Orders"}
              </button>
            )}
          </div>
        )}

        {activeTab === "earnings" && (
          <div className="space-y-4">
            {sellerSummaries.length === 0 ? (
              <div className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">
                No sellers / affiliates found.
              </div>
            ) : (
              sellerSummaries.map((summary) => (
                <div key={summary.seller_code} className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="mb-3 flex items-start justify-between">
                    <div>
                      <p className="font-bold">{summary.seller_name}</p>
                      <p className="text-xs text-gray-500">Code: {summary.seller_code}</p>
                    </div>

                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold">
                      {summary.commission_percent}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">Orders</p>
                      <p className="font-bold">{summary.orders_count}</p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">Unpaid</p>
                      <p className="font-bold">{summary.unpaid_orders_count}</p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">Sales</p>
                      <p className="font-bold">${summary.total_sales.toFixed(2)}</p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">Est. Payout</p>
                      <p className="font-bold">${summary.estimated_commission.toFixed(2)}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}




        {activeTab === "inventory-margins" && (
          <div className="space-y-5">
            <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-3 shadow-sm">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {([
                  ["sales", "Sales Performance"],
                  ["inventory", "Inventory Snapshot"],
                  ["single-order", "Single Order Snapshot"],
                  ["discounts", "Discounts"],
                ] as const).map(([section, label]) => (
                  <button key={section} type="button" onClick={() => setMarginSection(section)}
                    aria-pressed={marginSection === section}
                    className={`rounded-full px-4 py-3 text-sm font-bold shadow-sm transition-all active:scale-95 ${marginSection === section
                      ? "bg-[#A79B8E] text-white"
                      : "border border-[#D8D1C8] bg-white text-[#7F756B] hover:bg-[#F8F5F1]"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {marginSection === "sales" && (
              <div className="space-y-5">
                <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                        Sales Reporting
                      </p>

                      <h2 className="mt-1 text-xl font-bold text-[#5F554C]">
                        Sales Performance
                      </h2>

                      <p className="mt-2 text-sm leading-6 text-[#6F655C]">
                        View actual units sold, revenue, product cost, gross profit,
                        and margin for paid orders. Revenue and gross profit reflect promo discounts.
                      </p>
                    </div>

                    <div className="grid w-full gap-2 sm:w-auto sm:min-w-[210px]">
                      <button
                        type="button"
                        onClick={exportSalesPerformanceCsv}
                        title="Export the product-level sales summary for the selected date range."
                        className="rounded-full bg-[#A79B8E] px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
                      >
                        Export Sales CSV
                      </button>
                      <button
                        type="button"
                        onClick={exportOrderDetailsCsv}
                        disabled={orderDetailsExporting}
                        title="Export customer and order details for the selected date range, including an order summary and saved product costs."
                        className="rounded-full border border-[#D8D1C8] bg-white px-5 py-3 text-sm font-bold text-[#7F756B] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95 disabled:cursor-wait disabled:opacity-60"
                      >
                        {orderDetailsExporting ? "Preparing order report…" : "Export Order Details CSV"}
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <select
                      value={salesPeriod}
                      onChange={(e) =>
                        setSalesPeriod(
                          e.target.value as "all" | "this-month" | "last-month" | "custom"
                        )
                      }
                      className="rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    >
                      <option value="all">All Time</option>
                      <option value="this-month">This Month</option>
                      <option value="last-month">Last Month</option>
                      <option value="custom">Custom Month</option>
                    </select>

                    <input
                      type="month"
                      value={salesMonth}
                      onChange={(e) => setSalesMonth(e.target.value)}
                      disabled={salesPeriod !== "custom"}
                      className="rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20 disabled:bg-gray-100 disabled:text-gray-400"
                    />

                    <div className="rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] px-4 py-3 text-sm font-semibold text-[#6F655C]">
                      Orders Counted:{" "}
                      <span className="font-bold text-[#5F554C]">
                        {salesSummary.ordersCount}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Units Sold
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {salesSummary.unitsSold}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Revenue
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {formatCurrency(salesSummary.revenue)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Product Cost
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {formatCurrency(salesSummary.cost)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Gross Profit
                    </p>
                    <p className="mt-2 text-xl font-bold text-green-700">
                      {formatCurrency(salesSummary.profit)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Avg. Margin
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {formatPercent(salesAverageMargin)}
                    </p>
                  </div>
                </div>

                <div className="hidden rounded-[24px] border border-[#E6E0D8] bg-white shadow-sm lg:block">
                  <div className="grid grid-cols-[1.8fr_1fr_0.7fr_1fr_1fr_1fr_0.8fr] items-center gap-4 border-b border-[#E6E0D8] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#7F756B]">
                    <p>Product</p>
                    <p>Product Code</p>
                    <p className="text-center">Sold</p>
                    <p className="text-right">Revenue</p>
                    <p className="text-right">Cost</p>
                    <p className="text-right">Profit</p>
                    <p className="text-right">Margin</p>
                  </div>

                  <div className="divide-y divide-[#EFEAE4]">
                    {salesRows.length === 0 ? (
                      <div className="px-4 py-6 text-center text-sm font-semibold text-[#6F655C]">
                        No paid sales found for this period.
                      </div>
                    ) : (
                      salesRows.map((row) => {
                        const rowMargin =
                          row.revenue > 0 ? (row.profit / row.revenue) * 100 : 0;

                        return (
                          <div
                            key={row.productCode}
                            className="grid grid-cols-[1.8fr_1fr_0.7fr_1fr_1fr_1fr_0.8fr] items-center gap-4 px-4 py-4 text-sm text-[#5F554C]"
                          >
                            <div>
                              <p className="font-bold text-[#1F1A17]">
                                {row.productName}
                              </p>
                            </div>

                            <p className="text-xs font-semibold text-[#9A9188]">
                              {row.productCode}
                            </p>

                            <p className="text-center font-bold">
                              {row.quantitySold}
                            </p>

                            <p className="text-right font-semibold">
                              {formatCurrency(row.revenue)}
                            </p>

                            <p className="text-right">
                              {formatCurrency(row.cost)}
                            </p>

                            <p
                              className={`text-right font-bold ${row.profit >= 0 ? "text-green-700" : "text-red-600"
                                }`}
                            >
                              {formatCurrency(row.profit)}
                            </p>

                            <p className="text-right font-bold">
                              {formatPercent(rowMargin)}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="space-y-3 lg:hidden">
                  {salesRows.length === 0 ? (
                    <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 text-center text-sm text-[#6F655C] shadow-sm">
                      No paid sales found for this period.
                    </div>
                  ) : (
                    salesRows.map((row) => {
                      const rowMargin =
                        row.revenue > 0 ? (row.profit / row.revenue) * 100 : 0;

                      return (
                        <div
                          key={row.productCode}
                          className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-lg font-bold text-[#1F1A17]">
                                {row.productName}
                              </p>

                              <p className="mt-1 text-xs font-semibold text-[#9A9188]">
                                {row.productCode}
                              </p>
                            </div>

                            <span className="rounded-full bg-[#F8F5F1] px-3 py-1 text-xs font-bold text-[#7F756B]">
                              Sold: {row.quantitySold}
                            </span>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div className="rounded-2xl bg-[#FBFAF8] p-3">
                              <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                                Revenue
                              </p>
                              <p className="mt-1 font-bold text-[#5F554C]">
                                {formatCurrency(row.revenue)}
                              </p>
                            </div>

                            <div className="rounded-2xl bg-[#FBFAF8] p-3">
                              <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                                Cost
                              </p>
                              <p className="mt-1 font-bold text-[#5F554C]">
                                {formatCurrency(row.cost)}
                              </p>
                            </div>

                            <div className="rounded-2xl bg-[#FBFAF8] p-3">
                              <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                                Profit
                              </p>
                              <p className="mt-1 font-bold text-green-700">
                                {formatCurrency(row.profit)}
                              </p>
                            </div>

                            <div className="rounded-2xl bg-[#FBFAF8] p-3">
                              <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                                Margin
                              </p>
                              <p className="mt-1 font-bold text-[#5F554C]">
                                {formatPercent(rowMargin)}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {marginSection === "single-order" && (
              <div className="space-y-5">
                <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                      Order Lookup
                    </p>
                    <h3 className="text-lg font-bold text-[#5F554C]">Single Order Snapshot</h3>
                    <p className="text-sm leading-6 text-[#6F655C]">
                      Enter an order number to view its customer details, discounts, shipping,
                      product cost, and gross product profit.
                    </p>
                  </div>

                  <form
                    className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void findSingleOrderSnapshot();
                    }}
                  >
                    <input
                      type="text"
                      value={singleOrderSearch}
                      onChange={(event) => setSingleOrderSearch(event.target.value)}
                      placeholder="Order number, e.g. AA7139E0"
                      aria-label="Order number"
                      autoComplete="off"
                      className="min-w-0 rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-semibold text-[#5F554C] outline-none placeholder:font-normal placeholder:text-[#A79B8E] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    />
                    <button
                      type="submit"
                      disabled={singleOrderLoading || !singleOrderSearch.trim()}
                      className="rounded-full bg-[#A79B8E] px-6 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 disabled:cursor-wait disabled:opacity-60"
                    >
                      {singleOrderLoading ? "Searching…" : "Find order"}
                    </button>
                  </form>

                  {singleOrderError && (
                    <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                      {singleOrderError}
                    </p>
                  )}

                  {singleOrderSnapshot && singleOrderBreakdown && (
                    <div className="mt-5 space-y-5 border-t border-[#EEE8E1] pt-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                            Order #{singleOrderSnapshot.order_number || singleOrderSnapshot.id.slice(0, 8).toUpperCase()}
                          </p>
                          <h4 className="mt-1 text-lg font-bold text-[#5F554C]">
                            {singleOrderSnapshot.customer_name || "Customer"}
                          </h4>
                          <p className="mt-1 break-all text-sm text-[#6F655C]">
                            {singleOrderSnapshot.customer_email}
                            {singleOrderSnapshot.customer_phone ? ` · ${singleOrderSnapshot.customer_phone}` : ""}
                          </p>
                          <p className="mt-2 text-sm text-[#6F655C]">
                            {new Intl.DateTimeFormat("en-US", {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone: "America/New_York",
                            }).format(new Date(singleOrderSnapshot.created_at))} ET
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs font-bold">
                          <span className="rounded-full bg-[#F4F1ED] px-3 py-1.5 text-[#6F655C]">
                            Payment: {singleOrderSnapshot.payment_status || "pending"}
                          </span>
                          <span className="rounded-full bg-[#F4F1ED] px-3 py-1.5 text-[#6F655C]">
                            Order: {singleOrderSnapshot.order_status || "pending"}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[#EEE8E1] bg-[#FBFAF8] p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">Shipping address</p>
                        <p className="mt-1 text-sm leading-6 text-[#5F554C]">{singleOrderSnapshot.customer_address || "Not provided"}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                          ["Product subtotal", formatCurrency(singleOrderBreakdown.productSubtotal)],
                          ["Product discount", `−${formatCurrency(singleOrderBreakdown.productDiscount)}`],
                          ["Net product sales", formatCurrency(singleOrderBreakdown.netProductSales)],
                          ["Shipping charged", formatCurrency(singleOrderBreakdown.shippingCharged)],
                          ["Order total", formatCurrency(singleOrderBreakdown.orderTotal)],
                          ["Product cost at sale", singleOrderBreakdown.productCost == null ? "Unavailable" : formatCurrency(singleOrderBreakdown.productCost)],
                          ["Gross product profit", singleOrderBreakdown.grossProductProfit == null ? "Unavailable" : formatCurrency(singleOrderBreakdown.grossProductProfit)],
                        ].map(([label, value]) => (
                          <div key={label} className="rounded-2xl border border-[#EEE8E1] bg-white p-3">
                            <p className="text-xs font-semibold text-[#8F8276]">{label}</p>
                            <p className={`mt-1 text-base font-bold ${label === "Gross product profit" && singleOrderBreakdown.grossProductProfit != null ? "text-green-700" : "text-[#5F554C]"}`}>
                              {value}
                            </p>
                            {label === "Shipping charged" && singleOrderBreakdown.shippingDiscount > 0 && (
                              <p className="mt-1 text-xs text-[#8F8276]">Before discount {formatCurrency(singleOrderBreakdown.shippingFee)} · discount {formatCurrency(singleOrderBreakdown.shippingDiscount)}</p>
                            )}
                          </div>
                        ))}
                      </div>

                      <div>
                        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <h4 className="font-bold text-[#5F554C]">Product breakdown</h4>
                          <button
                            type="button"
                            onClick={exportSingleOrderSnapshotCsv}
                            className="rounded-full border border-[#D8D1C8] bg-white px-4 py-2.5 text-sm font-bold text-[#7F756B] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                          >
                            Export this order CSV
                          </button>
                        </div>
                        <div className="overflow-x-auto rounded-2xl border border-[#E6E0D8]">
                          <table className="w-full min-w-[850px] text-left text-sm">
                            <thead className="bg-[#F8F5F1] text-xs uppercase tracking-wide text-[#7F756B]">
                              <tr>
                                <th className="px-4 py-3">Product</th>
                                <th className="px-4 py-3">Code</th>
                                <th className="px-4 py-3 text-right">Qty</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3 text-right">Discount</th>
                                <th className="px-4 py-3 text-right">Net sales</th>
                                <th className="px-4 py-3 text-right">Cost</th>
                                <th className="px-4 py-3 text-right">Profit</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EEE8E1] text-[#5F554C]">
                              {singleOrderBreakdown.lines.map((line, index) => (
                                <tr key={`${line.productCode}-${index}`}>
                                  <td className="px-4 py-3 font-semibold">{line.productName}</td>
                                  <td className="px-4 py-3 text-xs text-[#8F8276]">{line.productCode || "—"}</td>
                                  <td className="px-4 py-3 text-right">{line.quantity}</td>
                                  <td className="px-4 py-3 text-right">{formatCurrency(line.grossSales)}</td>
                                  <td className="px-4 py-3 text-right">{formatCurrency(line.discount)}</td>
                                  <td className="px-4 py-3 text-right font-semibold">{formatCurrency(line.netSales)}</td>
                                  <td className="px-4 py-3 text-right">{line.cost == null ? "—" : formatCurrency(line.cost)}</td>
                                  <td className={`px-4 py-3 text-right font-bold ${line.profit == null ? "text-[#8F8276]" : line.profit >= 0 ? "text-green-700" : "text-red-600"}`}>
                                    {line.profit == null ? "—" : formatCurrency(line.profit)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-[#8F8276]">
                          Product discount is allocated proportionally across items. Gross product profit is net product sales minus saved product cost at sale; it excludes shipping and other operating expenses.
                          {!singleOrderBreakdown.hasCompleteCostSnapshot && " Cost and profit are unavailable because this order does not have a complete cost-at-sale snapshot."}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}

            {marginSection === "discounts" && (
              <div className="space-y-5 text-[#5F554C]">
                <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold">Promo Discounts</h2>
                      <p className="mt-2 text-sm text-[#6F655C]">Merchandise and shipping discounts on paid orders, excluding cancellations.</p>
                    </div>
                    <button type="button" onClick={exportDiscountsCsv} disabled={discountOrders.length === 0}
                      className="rounded-full bg-[#A79B8E] px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50">
                      Export Discounts CSV
                    </button>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <select aria-label="Discount report period" value={salesPeriod}
                      onChange={(event) => setSalesPeriod(event.target.value as typeof salesPeriod)}
                      className="min-w-0 rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold">
                      <option value="all">All Time</option>
                      <option value="this-month">This Month</option>
                      <option value="last-month">Last Month</option>
                      <option value="custom">Custom Month</option>
                    </select>
                    <input aria-label="Discount report month" type="month" value={salesMonth}
                      onChange={(event) => setSalesMonth(event.target.value)} disabled={salesPeriod !== "custom"}
                      className="min-w-0 rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold disabled:bg-gray-100 disabled:text-gray-400" />
                    <select aria-label="Filter by promo code" value={discountCodeFilter}
                      onChange={(event) => setDiscountCodeFilter(event.target.value)}
                      className="min-w-0 rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-sm font-bold">
                      <option value="">All promo codes</option>
                      {promoCodeOptions.map((code) => <option key={code} value={code}>{code}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["Total discounts", formatCurrency(totalDiscounts)],
                    ["Discounted orders", discountOrders.length],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">{label}</p>
                      <p className="mt-2 text-xl font-bold">{value}</p>
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-[22px] border border-[#E6E0D8] bg-white shadow-sm">
                  {discountOrders.length === 0 ? (
                    <p className="p-5 text-sm text-[#6F655C]">No paid orders with promo discounts match these filters.</p>
                  ) : (
                    <table className="w-full whitespace-nowrap text-left text-sm">
                      <thead className="bg-[#FBFAF8] text-xs uppercase tracking-wide">
                        <tr>
                          <th scope="col" className="px-4 py-3">Order</th>
                          <th scope="col" className="px-4 py-3">Date</th>
                          <th scope="col" className="px-4 py-3">Promo code</th>
                          <th scope="col" className="px-4 py-3 text-right">Discount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E0D8]">
                        {discountOrders.map((order) => (
                          <tr key={order.id}>
                            <td className="px-4 py-3 font-bold">#{order.order_number || order.id.slice(0, 8).toUpperCase()}</td>
                            <td className="px-4 py-3">{new Date(order.created_at).toLocaleDateString()}</td>
                            <td className="px-4 py-3">{order.promo_code}{Number(order.shipping_discount_amount) > 0 ? " · Free shipping" : ""}</td>
                            <td className="px-4 py-3 text-right font-bold">{formatCurrency(orderPromoSavings(order))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {marginSection === "inventory" && (
              <div className="space-y-5">
                <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                        Inventory Snapshot
                      </p>

                      <h2 className="mt-1 text-xl font-bold text-[#5F554C]">
                        Margins & Inventory
                      </h2>

                      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6F655C]">
                        Track current product cost, sale price, inventory value,
                        profit per unit, estimated margin, and potential earnings
                        from current stock.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={exportMarginsCsv}
                      className="flex h-11 items-center justify-center rounded-full bg-[#A79B8E] px-5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
                    >
                      Export CSV
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Inventory Cost
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {formatCurrency(marginSummary.totalInventoryCost)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Potential Revenue
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {formatCurrency(marginSummary.totalPotentialRevenue)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Potential Profit
                    </p>
                    <p className="mt-2 text-xl font-bold text-green-700">
                      {formatCurrency(marginSummary.totalPotentialProfit)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Avg. Margin
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {formatPercent(marginSummary.averageMargin)}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Units in Stock
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {marginSummary.totalUnits}
                    </p>
                  </div>

                  <div className="rounded-[22px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Low Stock
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#5F554C]">
                      {marginSummary.lowStockCount}
                    </p>
                  </div>
                </div>

                <div className="hidden rounded-[24px] border border-[#E6E0D8] bg-white shadow-sm lg:block">
                  <div className="grid grid-cols-[1.6fr_0.7fr_0.55fr_1fr_0.85fr_0.85fr_0.75fr_0.9fr_0.9fr_0.9fr] items-center gap-4 border-b border-[#E6E0D8] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#7F756B]">
                    <p>Product</p>
                    <p className="text-center">Dosage</p>
                    <p className="text-center">Stock</p>
                    <p>Cost</p>
                    <p className="text-right">Price</p>
                    <p className="text-right">Profit</p>
                    <p className="text-right">Margin</p>
                    <p className="text-right">Inventory</p>
                    <p className="text-right">Revenue</p>
                    <p className="text-right">Potential</p>
                  </div>

                  <div className="divide-y divide-[#EFEAE4]">
                    {marginRows.map((row) => {
                      const hasDraft = Boolean(variantDrafts[row.variant.id]);

                      return (
                        <div
                          key={row.variant.id}
                          className="grid grid-cols-[1.6fr_0.7fr_0.55fr_1fr_0.85fr_0.85fr_0.75fr_0.9fr_0.9fr_0.9fr] items-center gap-4 px-4 py-4 text-sm text-[#5F554C]"
                        >
                          <div>
                            <p className="font-bold text-[#1F1A17]">
                              {row.productName}
                            </p>
                            <p className="mt-1 text-xs text-[#9A9188]">
                              {row.productCode}
                            </p>
                          </div>

                          <p className="text-center font-semibold">{row.dosage}</p>

                          <p className="text-center font-semibold">{row.stock}</p>

                          <input
                            type="text"
                            inputMode="decimal"
                            className="h-10 w-full rounded-xl border border-[#D8D1C8] bg-white px-3 text-sm font-semibold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                            value={getMarginCostInputValue(row.variant.id, row.cost)}
                            onFocus={(e) => {
                              if (e.target.value === "0.00") {
                                setMarginCostInputs((current) => ({
                                  ...current,
                                  [row.variant.id]: "",
                                }));
                              } else {
                                e.target.select();
                              }
                            }}
                            onChange={(e) =>
                              updateMarginCostInput(row.variant.id, e.target.value)
                            }
                            onBlur={() => formatMarginCostInput(row.variant.id)}
                          />

                          <p className="text-right font-semibold">
                            {formatCurrency(row.price)}
                          </p>

                          <p
                            className={`text-right font-bold ${row.profitPerUnit >= 0
                              ? "text-green-700"
                              : "text-red-600"
                              }`}
                          >
                            {formatCurrency(row.profitPerUnit)}
                          </p>

                          <p className="text-right font-bold">
                            {formatPercent(row.marginPercent)}
                          </p>

                          <p className="text-right">
                            {formatCurrency(row.inventoryCostValue)}
                          </p>

                          <p className="text-right">
                            {formatCurrency(row.potentialRevenue)}
                          </p>

                          <div className="text-right">
                            <p className="font-bold text-green-700">
                              {formatCurrency(row.potentialProfit)}
                            </p>

                            {hasDraft && (
                              <button
                                type="button"
                                onClick={() => saveProductVariant(row.variant.id)}
                                className="mt-2 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-bold text-green-700"
                              >
                                Save
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-4 lg:hidden">
                  {marginRows.map((row) => {
                    const hasDraft = Boolean(variantDrafts[row.variant.id]);

                    return (
                      <div
                        key={row.variant.id}
                        className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm"
                      >
                        <div className="mb-4 flex items-start justify-between gap-4">
                          <div>
                            <p className="text-lg font-bold text-[#1F1A17]">
                              {row.productName}
                            </p>

                            <p className="mt-1 text-sm font-semibold text-[#7F756B]">
                              {row.dosage} · {row.productCode}
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${row.stock <= 0
                              ? "bg-red-100 text-red-700"
                              : row.stock <= Number(row.variant.low_stock_threshold || 0)
                                ? "bg-yellow-100 text-yellow-700"
                                : "bg-green-100 text-green-700"
                              }`}
                          >
                            Stock: {row.stock}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                            Cost
                            <input
                              type="text"
                              inputMode="decimal"
                              className="mt-1 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-bold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                              value={getMarginCostInputValue(row.variant.id, row.cost)}
                              onFocus={(e) => {
                                if (e.target.value === "0.00") {
                                  setMarginCostInputs((current) => ({
                                    ...current,
                                    [row.variant.id]: "",
                                  }));
                                } else {
                                  e.target.select();
                                }
                              }}
                              onChange={(e) =>
                                updateMarginCostInput(row.variant.id, e.target.value)
                              }
                              onBlur={() => formatMarginCostInput(row.variant.id)}
                            />
                          </label>

                          <div className="rounded-2xl bg-[#FBFAF8] p-3">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                              Price
                            </p>
                            <p className="mt-1 text-lg font-bold text-[#5F554C]">
                              {formatCurrency(row.price)}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-[#FBFAF8] p-3">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                              Profit / Unit
                            </p>
                            <p
                              className={`mt-1 text-lg font-bold ${row.profitPerUnit >= 0
                                ? "text-green-700"
                                : "text-red-600"
                                }`}
                            >
                              {formatCurrency(row.profitPerUnit)}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-[#FBFAF8] p-3">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                              Margin
                            </p>
                            <p className="mt-1 text-lg font-bold text-[#5F554C]">
                              {formatPercent(row.marginPercent)}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-[#FBFAF8] p-3">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                              Inventory Cost
                            </p>
                            <p className="mt-1 text-lg font-bold text-[#5F554C]">
                              {formatCurrency(row.inventoryCostValue)}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-[#FBFAF8] p-3">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                              Potential Profit
                            </p>
                            <p className="mt-1 text-lg font-bold text-green-700">
                              {formatCurrency(row.potentialProfit)}
                            </p>
                          </div>
                        </div>

                        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                          Notes
                          <textarea
                            className="mt-1 min-h-[90px] w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                            value={
                              variantDrafts[row.variant.id]?.margin_notes ??
                              row.variant.margin_notes ??
                              ""
                            }
                            onChange={(e) =>
                              updateVariantDraft(row.variant.id, {
                                margin_notes: e.target.value,
                              })
                            }
                            placeholder="Supplier notes, restock notes, pricing notes..."
                          />
                        </label>

                        <div className="mt-4 grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => saveProductVariant(row.variant.id)}
                            disabled={!hasDraft}
                            className={`rounded-full py-3 text-sm font-bold transition-all active:scale-95 ${hasDraft
                              ? "bg-[#A79B8E] text-white shadow-sm"
                              : "bg-gray-100 text-gray-400"
                              }`}
                          >
                            Save
                          </button>

                          <button
                            type="button"
                            onClick={() => cancelProductVariantDraft(row.variant.id)}
                            disabled={!hasDraft}
                            className="rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] disabled:text-gray-400"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "products" && (
          <div className="space-y-4">
            <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-[#5F554C]">Products</h2>
                  <p className="mt-1 max-w-md text-sm leading-6 text-[#6F655C]">
                    Manage products, variants, prices, stock, images, protocols, and product information.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <button
                    onClick={() => setShowAddProduct((value) => !value)}
                    className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#A79B8E] px-4 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 sm:min-w-[150px]"
                  >
                    <span className="text-xl leading-none">＋</span>
                    <span className="hidden sm:inline">Add Product</span>
                    <span className="sm:hidden">Product</span>
                  </button>

                  <button
                    onClick={() => setShowAddVariant((value) => !value)}
                    className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#A79B8E] px-4 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 sm:min-w-[150px]"
                  >
                    <span className="text-xl leading-none">＋</span>
                    <span className="hidden sm:inline">Add Variant</span>
                    <span className="sm:hidden">Variant</span>
                  </button>
                </div>
              </div>
            </div>





            {showAddProduct && (
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-lg font-bold">Add Product</h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs text-gray-500">
                    Product Name
                    <input
                      type="text"
                      value={newProduct.name}
                      onChange={(e) =>
                        setNewProduct((current) => ({
                          ...current,
                          name: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                      placeholder="Retatrutide"
                    />
                  </label>

                  <label className="text-xs text-gray-500">
                    Slug
                    <input
                      type="text"
                      value={newProduct.slug}
                      onChange={(e) =>
                        setNewProduct((current) => ({
                          ...current,
                          slug: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                      placeholder="retatrutide"
                    />
                  </label>

                  <label className="text-xs text-gray-500">
                    Category
                    <select
                      value={newProduct.category}
                      onChange={(e) =>
                        setNewProduct((current) => ({
                          ...current,
                          category: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                    >
                      {PRODUCT_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs text-gray-500 sm:col-span-2">
                    Description
                    <textarea
                      value={newProduct.description}
                      onChange={(e) =>
                        setNewProduct((current) => ({
                          ...current,
                          description: e.target.value,
                        }))
                      }
                      className="mt-1 min-h-[90px] w-full rounded-xl border p-3 text-black"
                      placeholder="Short product description"
                    />
                  </label>
                </div>

                <div className="mt-4 flex gap-3">
                  <button
                    onClick={createProduct}
                    className="flex h-11 w-36 items-center justify-center gap-2 rounded-2xl border border-green-200 bg-green-50 text-sm font-semibold text-green-700 transition-all active:scale-95"
                  >
                    Create
                  </button>

                  <button
                    onClick={() => setShowAddProduct(false)}
                    className="flex h-11 w-36 items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-sm font-semibold text-red-600 transition-all active:scale-95"
                  >
                    Cancel
                  </button>
                </div>
              </div>





            )}



            {showAddVariant && (
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-lg font-bold">Add Variant</h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs text-gray-500">
                    Product
                    <select
                      value={newVariant.product_id}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          product_id: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                    >
                      <option value="">Select product</option>
                      {adminProducts.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs text-gray-500">
                    Variant Label
                    <input
                      type="text"
                      value={newVariant.label}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          label: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                      placeholder="10mg"
                    />
                  </label>

                  <label className="text-xs text-gray-500">
                    Product Code
                    <input
                      type="text"
                      value={newVariant.product_code}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          product_code: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                      placeholder="test-product-10mg"
                    />
                  </label>

                  <label className="text-xs text-gray-500">
                    Cost Per Unit
                    <input
                      type="number"
                      step="0.01"
                      value={newVariant.cost_per_unit}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          cost_per_unit: Number(e.target.value || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                    />
                  </label>

                  <label className="text-xs text-gray-500">

                    Stock
                    <input
                      type="number"
                      value={newVariant.stock_quantity}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          stock_quantity: Number(e.target.value || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                    />
                  </label>

                  <label className="text-xs text-gray-500">
                    Price Zone 1
                    <input
                      type="number"
                      value={newVariant.price_zone1}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          price_zone1: Number(e.target.value || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                    />
                  </label>

                  <label className="text-xs text-gray-500">
                    Price Zone 2
                    <input
                      type="number"
                      value={newVariant.price_zone2}
                      onChange={(e) =>
                        setNewVariant((current) => ({
                          ...current,
                          price_zone2: Number(e.target.value || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border p-3 text-black"
                    />
                  </label>
                </div>

                <div className="mt-4 flex gap-3">
                  <button
                    onClick={createVariant}
                    className="flex h-11 w-36 items-center justify-center gap-2 rounded-2xl border border-green-200 bg-green-50 text-sm font-semibold text-green-700 transition-all active:scale-95"
                  >
                    Create
                  </button>

                  <button
                    onClick={() => setShowAddVariant(false)}
                    className="flex h-11 w-36 items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-sm font-semibold text-red-600 transition-all active:scale-95"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}


            {productVariants.length === 0 ? (
              <div className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">
                No product variants found.
              </div>
            ) : (
              productVariants.map((variant) => {
                const draft = variantDrafts[variant.id] || {};

                const parentProduct = adminProducts.find(
                  (product) => product.id === variant.product_id
                );
                const currentStock = draft.stock_quantity ?? variant.stock_quantity;
                const currentLowStock =
                  draft.low_stock_threshold ?? variant.low_stock_threshold;
                const currentActive = draft.active ?? variant.active;
                const currentVisibleWhenOut =
                  draft.visible_when_out_of_stock ??
                  variant.visible_when_out_of_stock;

                const isOut = Number(currentStock) <= 0;
                const isLow =
                  Number(currentStock) > 0 &&
                  Number(currentStock) <= Number(currentLowStock);
                const hasChanges = Boolean(variantDrafts[variant.id]);

                return (
                  <div
                    key={variant.id}
                    className={`rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm ${!variant.active ? "opacity-50" : ""
                      }`}
                  >
                    <div className="mb-4 grid grid-cols-[72px_1fr] gap-4 sm:grid-cols-[80px_1fr_auto_auto] sm:items-center">
                      {variant.image_url ? (
                        <img
                          src={variant.image_url}
                          className="h-[72px] w-[72px] rounded-2xl bg-[#F6F3EF] object-contain sm:h-20 sm:w-20"
                          alt={variant.product_name}
                        />
                      ) : (
                        <div className="h-[72px] w-[72px] rounded-2xl bg-[#F6F3EF] sm:h-20 sm:w-20" />
                      )}

                      <div className="min-w-0">
                        <div className="flex min-w-0 items-start gap-2">
                          <p className="break-words text-base font-bold leading-tight text-[#1F1A17] sm:text-lg">
                            {variant.product_name} {variant.label}
                          </p>

                          {parentProduct && (
                            <button
                              type="button"
                              onClick={() =>
                                openProductNameEditModal(
                                  parentProduct.id,
                                  parentProduct.name || variant.product_name || ""
                                )
                              }
                              className="mt-[-2px] flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D8D1C8] bg-[#F8F5F1] text-[#A79B8E] shadow-sm transition-all hover:bg-[#EFE8E1] active:scale-95"
                              aria-label="Edit product name"
                              title="Edit product name"
                            >
                              <svg
                                className="h-4 w-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L17.5 5.5a2.1 2.1 0 0 0-3 0L4 16v4Z"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M13.5 6.5l4 4"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                />
                              </svg>
                            </button>
                          )}
                        </div>

                        <p className="mt-1 break-words text-xs leading-5 text-[#9A9188]">
                          {variant.product_code}
                        </p>
                      </div>

                      <div className="col-span-2 flex justify-start sm:col-span-1 sm:justify-center">
                        <span
                          className={`rounded-full px-4 py-1.5 text-xs font-bold shadow-sm ${isOut
                            ? "bg-red-100 text-red-700"
                            : isLow
                              ? "bg-[#F8E8D8] text-[#9A5A1E]"
                              : "bg-[#A79B8E] text-white"
                            }`}
                        >
                          {isOut ? "Out" : isLow ? "Low" : "In Stock"}
                        </span>
                      </div>

                      <button
                        onClick={() => toggleVariantExpanded(variant.id)}
                        className="col-span-2 flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#D8D1C8] bg-white px-4 text-sm font-bold text-[#5F554C] shadow-sm transition-all hover:bg-[#F6F3EF] active:scale-95 sm:col-span-1 sm:w-[132px]"
                      >
                        <span>{isOut ? "Out" : isLow ? "Low" : "In Stock"}</span>
                        <span className="text-[#A79B8E]">
                          {expandedVariants[variant.id] ? "▲" : "▼"}
                        </span>
                      </button>
                    </div>






                    {expandedVariants[variant.id] && (
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <label className="text-xs text-gray-500">
                          Price Zone 1
                          <input
                            type="number"
                            className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-black outline-none focus:border-black"
                            value={draft.price_zone1 ?? variant.price_zone1}
                            onChange={(e) =>
                              updateVariantDraft(variant.id, {
                                price_zone1: Number(e.target.value || 0),
                              })
                            }
                          />
                        </label>

                        <label className="text-xs text-gray-500">
                          Price Zone 2
                          <input
                            type="number"
                            className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-black outline-none focus:border-black"
                            value={draft.price_zone2 ?? variant.price_zone2}
                            onChange={(e) =>
                              updateVariantDraft(variant.id, {
                                price_zone2: Number(e.target.value || 0),
                              })
                            }
                          />
                        </label>

                        <label className="text-xs text-gray-500">
                          Stock
                          <input
                            type="number"
                            className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-black outline-none focus:border-black"
                            value={draft.stock_quantity ?? variant.stock_quantity}
                            onChange={(e) =>
                              updateVariantDraft(variant.id, {
                                stock_quantity: Number(e.target.value || 0),
                              })
                            }
                          />
                        </label>

                        <label className="text-xs text-gray-500">
                          Low Stock Alert
                          <input
                            type="number"
                            className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-black outline-none focus:border-black"
                            value={
                              draft.low_stock_threshold ??
                              variant.low_stock_threshold
                            }
                            onChange={(e) =>
                              updateVariantDraft(variant.id, {
                                low_stock_threshold: Number(e.target.value || 0),
                              })
                            }
                          />
                        </label>


                        <div className="col-span-2 space-y-3">
                          <label className="text-xs text-gray-500">
                            Margin Notes
                            <textarea
                              className="mt-1 min-h-[90px] w-full rounded-xl border p-3 text-sm text-black"
                              value={
                                variantDrafts[variant.id]?.margin_notes ??
                                variant.margin_notes ??
                                ""
                              }
                              onChange={(e) =>
                                updateVariantDraft(variant.id, {
                                  margin_notes: e.target.value,
                                })
                              }
                              placeholder="Supplier notes, cost notes, restock notes, or pricing notes"
                            />
                          </label>
                          <label className="text-xs text-gray-500">
                            Product Description
                            <textarea
                              className="mt-1 min-h-[90px] w-full rounded-xl border p-3 text-sm text-black"
                              value={
                                variantDrafts[variant.id]?.kit_description ??
                                variant.kit_description ??
                                ""
                              }
                              onChange={(e) =>
                                updateVariantDraft(variant.id, {
                                  kit_description: e.target.value,
                                })
                              }
                              placeholder="Short description shown in the product information modal"
                            />
                          </label>

                          <label className="text-xs text-gray-500">
                            What’s Included
                            <textarea
                              className="mt-1 min-h-[110px] w-full rounded-xl border p-3 text-sm text-black"
                              value={
                                Array.isArray(variantDrafts[variant.id]?.kit_items)
                                  ? (variantDrafts[variant.id]?.kit_items as string[]).join("\n")
                                  : Array.isArray(variant.kit_items)
                                    ? variant.kit_items.join("\n")
                                    : ""
                              }
                              onChange={(e) =>
                                updateVariantDraft(variant.id, {
                                  kit_items: e.target.value
                                    .split("\n")
                                    .map((item) => item.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder={`1x Vial\n1x BAC Water\nAlcohol Pads\nSyringes\nFree Shipping`}
                            />
                          </label>

                          <label className="text-xs text-gray-500">
                            Protocol Image URL
                            <input
                              type="text"
                              className="mt-1 w-full rounded-xl border p-3 text-sm text-black"
                              value={
                                variantDrafts[variant.id]?.protocol_image_url ??
                                variant.protocol_image_url ??
                                ""
                              }
                              onChange={(e) =>
                                updateVariantDraft(variant.id, {
                                  protocol_image_url: e.target.value,
                                })
                              }
                              placeholder="Upload image or paste URL"
                            />
                          </label>



                          <div className="mt-3 rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-4">
                            <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                                  COA List Manager
                                </p>
                                <p className="mt-1 text-sm leading-6 text-[#6F655C]">
                                  Add multiple COAs for this variant. The storefront will show them as a
                                  clickable list ordered from newest to oldest.
                                </p>
                              </div>

                              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#7F756B]">
                                {getCurrentCoaList(variant).length} COA
                                {getCurrentCoaList(variant).length === 1 ? "" : "s"}
                              </span>
                            </div>

                            {getCurrentCoaList(variant).length > 0 ? (
                              <div className="mb-4 overflow-hidden rounded-2xl border border-[#E6E0D8] bg-white">
                                <div className="grid grid-cols-[1fr_0.7fr_0.7fr_auto] gap-2 border-b border-[#E6E0D8] bg-[#F8F5F1] px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#8F8276]">
                                  <p>Net Content</p>
                                  <p>Date</p>
                                  <p>Purity</p>
                                  <p className="text-right">Actions</p>
                                </div>

                                <div className="divide-y divide-[#EFEAE4]">
                                  {getCurrentCoaList(variant).map((coa, index) => (
                                    <div
                                      key={`${coa.imageUrl}-${index}`}
                                      className="grid grid-cols-[1fr_0.7fr_0.7fr_auto] items-center gap-2 px-3 py-3 text-sm"
                                    >
                                      <div>
                                        <p className="font-bold text-[#5F554C]">
                                          {coa.name || "Not listed"}
                                        </p>
                                      </div>

                                      <p className="font-semibold text-[#6F655C]">
                                        {coa.date || "—"}
                                      </p>

                                      <p className="font-bold text-green-700">
                                        {coa.purity || "—"}
                                      </p>

                                      <div className="flex justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => window.open(coa.imageUrl, "_blank")}
                                          className="rounded-full border border-[#D8D1C8] bg-white px-3 py-1.5 text-xs font-bold text-[#7F756B] transition hover:bg-[#F8F5F1]"
                                        >
                                          View
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => deleteCoaEntryFromVariant(variant, index)}
                                          className="rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-100"
                                        >
                                          Delete
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="mb-4 rounded-2xl border border-dashed border-[#D8D1C8] bg-white p-4 text-center text-sm font-semibold text-[#8F8276]">
                                No COAs added to the new list yet.
                              </div>
                            )}

                            <div className="rounded-2xl border border-[#E6E0D8] bg-white p-4">
                              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#7F756B]">
                                Add New COA
                              </p>

                              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                                <label className="text-xs text-gray-500">
                                  Net Content
                                  <input
                                    type="text"
                                    className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm text-black outline-none focus:border-[#A79B8E]"
                                    value={newCoaDrafts[variant.id]?.name ?? ""}
                                    onChange={(e) =>
                                      updateNewCoaDraft(variant.id, {
                                        name: e.target.value,
                                      })
                                    }
                                    placeholder="Example: 15.08mg"
                                  />
                                </label>

                                <label className="block min-w-0 w-full text-xs text-gray-500">
                                  Date
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="off"
                                    placeholder="YYYY-MM-DD"
                                    className="mt-1 block h-[52px] w-full min-w-0 max-w-full box-border rounded-xl border border-gray-200 bg-white px-3 text-base text-black outline-none focus:border-[#A79B8E]"
                                    value={newCoaDrafts[variant.id]?.date ?? ""}
                                    onChange={(e) =>
                                      updateNewCoaDraft(variant.id, {
                                        date: e.target.value,
                                      })
                                    }
                                  />
                                </label>

                                <label className="text-xs text-gray-500">
                                  Purity %
                                  <input
                                    type="text"
                                    className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm text-black outline-none focus:border-[#A79B8E]"
                                    value={newCoaDrafts[variant.id]?.purity ?? ""}
                                    onChange={(e) =>
                                      updateNewCoaDraft(variant.id, {
                                        purity: e.target.value,
                                      })
                                    }
                                    placeholder="Example: 99.72%"
                                  />
                                </label>
                              </div>

                              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                                <label className="cursor-pointer rounded-2xl border border-[#D8D1C8] bg-[#F8F5F1] p-4 text-sm font-bold text-[#7F756B] shadow-sm transition active:scale-95">
                                  {coaUploading[variant.id] ? "Converting / Uploading..." : "Upload COA Image or PDF"}
                                  <input
                                    type="file"
                                    accept="image/*,application/pdf,.pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      void uploadCoaListImage(variant.id, file);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>

                                <button
                                  type="button"
                                  onClick={() => addCoaEntryToVariant(variant)}
                                  disabled={!!coaUploading[variant.id]}
                                  className="rounded-full bg-[#A79B8E] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#978D82] active:scale-95"
                                >
                                  Add COA to List
                                </button>
                              </div>

                              {newCoaDrafts[variant.id]?.imageUrl && (
                                <div className="mt-3 rounded-2xl border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-700">
                                  COA image uploaded. Click “Add COA to List” to save it.
                                </div>
                              )}
                            </div>


                          </div>

                        </div>

                        {parentProduct && (
                          <div className="col-span-2 rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-4">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#7F756B]">
                              Product Card Buttons
                            </p>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <button
                                type="button"
                                onClick={() =>
                                  updateProductButtonSetting(
                                    parentProduct.id,
                                    "show_protocol_button",
                                    !(parentProduct.show_protocol_button !== false)
                                  )
                                }
                                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${parentProduct.show_protocol_button !== false
                                  ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                                  : "border-[#D8D1C8] bg-white text-[#7F756B]"
                                  }`}
                              >
                                Protocol:{" "}
                                {parentProduct.show_protocol_button !== false
                                  ? "Shown"
                                  : "Hidden"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  updateProductButtonSetting(
                                    parentProduct.id,
                                    "show_coa_button",
                                    !(parentProduct.show_coa_button !== false)
                                  )
                                }
                                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${parentProduct.show_coa_button !== false
                                  ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                                  : "border-[#D8D1C8] bg-white text-[#7F756B]"
                                  }`}
                              >
                                COA:{" "}
                                {parentProduct.show_coa_button !== false
                                  ? "Shown"
                                  : "Hidden"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  updateProductButtonSetting(
                                    parentProduct.id,
                                    "show_kit_button",
                                    !(parentProduct.show_kit_button !== false)
                                  )
                                }
                                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${parentProduct.show_kit_button !== false
                                  ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                                  : "border-[#D8D1C8] bg-white text-[#7F756B]"
                                  }`}
                              >
                                Product Info:{" "}
                                {parentProduct.show_kit_button !== false
                                  ? "Shown"
                                  : "Hidden"}
                              </button>
                            </div>

                            <p className="mt-3 text-xs leading-5 text-[#9A9188]">
                              These settings apply to every variant under this product.
                            </p>
                          </div>
                        )}

                        <div className="col-span-2 grid grid-cols-2 gap-3">
                          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#D8D1C8] bg-white p-4 text-sm font-bold text-[#5F554C] shadow-sm transition hover:bg-[#F8F5F1] active:scale-95">
                            <svg
                              className="h-5 w-5 text-[#A79B8E]"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <rect
                                x="4"
                                y="5"
                                width="16"
                                height="14"
                                rx="2"
                                stroke="currentColor"
                                strokeWidth="1.8"
                              />
                              <path
                                d="M8 14l2.2-2.2a1 1 0 0 1 1.4 0L14 14l1.2-1.2a1 1 0 0 1 1.4 0L20 16"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <circle
                                cx="9"
                                cy="9"
                                r="1.2"
                                fill="currentColor"
                              />
                            </svg>

                            <span className="text-xs sm:text-sm">Product Image</span>

                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                uploadVariantFile(variant.id, file, "product-images", "image_url");
                              }}
                            />
                          </label>

                          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#D8D1C8] bg-white p-4 text-sm font-bold text-[#5F554C] shadow-sm transition hover:bg-[#F8F5F1] active:scale-95">
                            <svg
                              className="h-5 w-5 text-[#A79B8E]"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M7 3.75h7.25L18 7.5v12.75H7V3.75Z"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M14.25 3.75V7.5H18"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M9.5 11h6M9.5 14h6M9.5 17h3.75"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                              />
                            </svg>

                            <span className="text-xs sm:text-sm">Protocol Image</span>

                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                uploadVariantFile(
                                  variant.id,
                                  file,
                                  "protocol-images",
                                  "protocol_image_url"
                                );
                              }}
                            />
                          </label>
                        </div>



                        <div className="col-span-2 grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              updateVariantDraft(variant.id, {
                                active: !currentActive,
                              })
                            }
                            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-xs font-bold shadow-sm transition-all active:scale-95 sm:text-sm ${currentActive
                              ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                              : "border-[#D8D1C8] bg-white text-[#7F756B] hover:bg-[#F8F5F1]"
                              }`}
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${currentActive
                                ? "bg-white/20 text-white"
                                : "bg-[#F8F5F1] text-[#A79B8E]"
                                }`}
                            >
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                                <path
                                  d="M5 13l4 4L19 7"
                                  stroke="currentColor"
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </span>

                            <span>Active: {currentActive ? "Yes" : "No"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateVariantDraft(variant.id, {
                                visible_when_out_of_stock: !currentVisibleWhenOut,
                              })
                            }
                            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-xs font-bold shadow-sm transition-all active:scale-95 sm:text-sm ${currentVisibleWhenOut
                              ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                              : "border-[#D8D1C8] bg-white text-[#7F756B] hover:bg-[#F8F5F1]"
                              }`}
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${currentVisibleWhenOut
                                ? "bg-white/20 text-white"
                                : "bg-[#F8F5F1] text-[#A79B8E]"
                                }`}
                            >
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                                <path
                                  d="M4 12s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinejoin="round"
                                />
                                <circle
                                  cx="12"
                                  cy="12"
                                  r="2"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                />
                              </svg>
                            </span>

                            <span>Show if Out: {currentVisibleWhenOut ? "Yes" : "No"}</span>
                          </button>
                        </div>

                        <div className="col-span-2 mt-4 flex gap-3">
                          <button
                            onClick={() => saveProductVariant(variant.id)}
                            disabled={!variantDrafts[variant.id]}
                            className={`flex h-11 w-32 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-all duration-150 active:scale-95 ${variantDrafts[variant.id]
                              ? "border-green-200 bg-green-50 text-green-700 shadow-sm hover:bg-green-100"
                              : "border-gray-200 bg-gray-50 text-gray-400"
                              }`}
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
                              <path d="M17 21v-8H7v8" />
                              <path d="M7 3v5h8" />
                            </svg>
                            Save
                          </button>

                          <button
                            onClick={() =>
                              setVariantDrafts((current) => {
                                const copy = { ...current };
                                delete copy[variant.id];
                                return copy;
                              })
                            }
                            disabled={!variantDrafts[variant.id]}
                            className={`flex h-11 w-32 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-all duration-150 active:scale-95 ${variantDrafts[variant.id]
                              ? "border-red-200 bg-red-50 text-red-600 shadow-sm hover:bg-red-100"
                              : "border-gray-200 bg-gray-50 text-gray-400"
                              }`}
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M18 6 6 18" />
                              <path d="m6 6 12 12" />
                            </svg>
                            Cancel
                          </button>
                        </div>





                      </div>)}
                  </div>
                );
              })
            )}

          </div>
        )}


        {activeTab === "settings" && siteSettings && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="text-lg font-bold">Site Settings</h2>
              <p className="text-sm text-gray-500">
                Control branding, contact info, footer, and storefront behavior.
              </p>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs text-gray-500">
                  Site Name
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={siteSettingsDraft.site_name ?? siteSettings.site_name}
                    onChange={(e) =>
                      updateSiteSettingsDraft({ site_name: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  Logo URL
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={siteSettingsDraft.logo_url ?? siteSettings.logo_url ?? ""}
                    onChange={(e) =>
                      updateSiteSettingsDraft({ logo_url: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  Email Logo URL
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={
                      siteSettingsDraft.email_logo_url ??
                      siteSettings.email_logo_url ??
                      ""
                    }
                    onChange={(e) =>
                      updateSiteSettingsDraft({ email_logo_url: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  Contact Email
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={
                      siteSettingsDraft.contact_email ??
                      siteSettings.contact_email ??
                      ""
                    }
                    onChange={(e) =>
                      updateSiteSettingsDraft({ contact_email: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  WhatsApp Number
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={
                      siteSettingsDraft.whatsapp_number ??
                      siteSettings.whatsapp_number ??
                      ""
                    }
                    onChange={(e) =>
                      updateSiteSettingsDraft({ whatsapp_number: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  Instagram URL
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={siteSettingsDraft.tiktok_url ?? siteSettings.tiktok_url ?? ""}
                    onChange={(e) =>
                      updateSiteSettingsDraft({ tiktok_url: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  TikTok URL
                  <input
                    type="url"
                    placeholder="https://www.tiktok.com/@yourname"
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={siteSettingsDraft.tiktok_profile_url ?? siteSettings.tiktok_profile_url ?? ""}
                    onChange={(e) => updateSiteSettingsDraft({ tiktok_profile_url: e.target.value })}
                  />
                </label>

                <label className="text-xs text-gray-500 sm:col-span-2">
                  Footer Text
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={
                      siteSettingsDraft.footer_text ?? siteSettings.footer_text ?? ""
                    }
                    onChange={(e) =>
                      updateSiteSettingsDraft({ footer_text: e.target.value })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  Default Seller Code
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={
                      siteSettingsDraft.default_seller_code ??
                      siteSettings.default_seller_code ??
                      ""
                    }
                    onChange={(e) =>
                      updateSiteSettingsDraft({
                        default_seller_code: e.target.value,
                      })
                    }
                  />
                </label>

                <label className="text-xs text-gray-500">
                  Primary Color
                  <input
                    className="mt-1 w-full rounded-xl border p-3 text-black"
                    value={
                      siteSettingsDraft.primary_color ??
                      siteSettings.primary_color ??
                      "#E53935"
                    }
                    onChange={(e) =>
                      updateSiteSettingsDraft({ primary_color: e.target.value })
                    }
                  />
                </label>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  onClick={() =>
                    updateSiteSettingsDraft({
                      reseller_mode_enabled: !(
                        siteSettingsDraft.reseller_mode_enabled ??
                        siteSettings.reseller_mode_enabled
                      ),
                    })
                  }
                  className={`rounded-2xl border p-4 text-sm font-semibold ${siteSettingsDraft.reseller_mode_enabled ??
                    siteSettings.reseller_mode_enabled
                    ? "bg-black text-white"
                    : "bg-white text-gray-700"
                    }`}
                >
                  Reseller Mode:{" "}
                  {(siteSettingsDraft.reseller_mode_enabled ??
                    siteSettings.reseller_mode_enabled)
                    ? "On"
                    : "Off"}
                </button>

                <button
                  onClick={() =>
                    updateSiteSettingsDraft({
                      show_reference_code: !(
                        siteSettingsDraft.show_reference_code ??
                        siteSettings.show_reference_code
                      ),
                    })
                  }
                  className={`rounded-2xl border p-4 text-sm font-semibold ${siteSettingsDraft.show_reference_code ??
                    siteSettings.show_reference_code
                    ? "bg-black text-white"
                    : "bg-white text-gray-700"
                    }`}
                >
                  Show Reference Code:{" "}
                  {(siteSettingsDraft.show_reference_code ??
                    siteSettings.show_reference_code)
                    ? "On"
                    : "Off"}
                </button>
              </div>

              <div className="mt-4 flex gap-3">
                <button
                  onClick={saveSiteSettings}
                  disabled={Object.keys(siteSettingsDraft).length === 0}
                  className={`h-11 rounded-2xl px-5 text-sm font-semibold ${Object.keys(siteSettingsDraft).length > 0
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-gray-50 text-gray-400 border border-gray-200"
                    }`}
                >
                  Save Settings
                </button>

                <button
                  onClick={() => setSiteSettingsDraft({})}
                  disabled={Object.keys(siteSettingsDraft).length === 0}
                  className="h-11 rounded-2xl border border-red-200 bg-red-50 px-5 text-sm font-semibold text-red-600"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "payments" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#A79B8E] p-4 text-white shadow-sm">
              <h2 className="text-lg font-bold">Payment Methods</h2>
              <p className="mt-1 text-sm leading-6 text-white/85">
                Enable payment options and customize customer payment instructions.
              </p>
            </div>

            {paymentMethods.map((method) => {
              const draft = paymentDrafts[method.id] || {};
              const enabled = draft.enabled ?? method.enabled;

              return (
                <div key={method.id} className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold">{method.display_label}</p>
                      <p className="text-xs text-gray-400">{method.name}</p>
                    </div>

                    <button
                      onClick={() =>
                        updatePaymentDraft(method.id, {
                          enabled: !enabled,
                        })
                      }
                      className={`rounded-2xl border px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${enabled
                        ? "border-black bg-black text-white"
                        : "border-gray-200 bg-white text-gray-500"
                        }`}
                    >
                      {enabled ? "Enabled" : "Disabled"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="text-xs text-gray-500">
                      Display Label
                      <input
                        className="mt-1 w-full rounded-xl border p-3 text-black"
                        value={draft.display_label ?? method.display_label}
                        onChange={(e) =>
                          updatePaymentDraft(method.id, {
                            display_label: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="text-xs text-gray-500">
                      Account / Payment Info
                      <input
                        className="mt-1 w-full rounded-xl border p-3 text-black"
                        value={draft.account_value ?? method.account_value ?? ""}
                        onChange={(e) =>
                          updatePaymentDraft(method.id, {
                            account_value: e.target.value,
                          })
                        }
                        placeholder="@username, phone number, email, etc."
                      />
                    </label>

                    <label className="text-xs text-gray-500 sm:col-span-2">
                      Customer Instructions
                      <textarea
                        className="mt-1 min-h-[100px] w-full rounded-xl border p-3 text-black"
                        value={draft.instructions ?? method.instructions ?? ""}
                        onChange={(e) =>
                          updatePaymentDraft(method.id, {
                            instructions: e.target.value,
                          })
                        }
                        placeholder="Tell customers how to complete this payment."
                      />
                    </label>
                  </div>

                  <div className="mt-4 flex gap-3">
                    <button
                      onClick={() => savePaymentMethod(method.id)}
                      disabled={!paymentDrafts[method.id]}
                      className={`flex h-11 w-32 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-all active:scale-95 ${paymentDrafts[method.id]
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "border-gray-200 bg-gray-50 text-gray-400"
                        }`}
                    >
                      Save
                    </button>

                    <button
                      onClick={() =>
                        setPaymentDrafts((current) => {
                          const copy = { ...current };
                          delete copy[method.id];
                          return copy;
                        })
                      }
                      disabled={!paymentDrafts[method.id]}
                      className={`flex h-11 w-32 items-center justify-center rounded-2xl border text-sm font-semibold transition-all active:scale-95 ${paymentDrafts[method.id]
                        ? "border-red-200 bg-red-50 text-red-600"
                        : "border-gray-200 bg-gray-50 text-gray-400"
                        }`}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="rounded-2xl bg-[#A79B8E] p-4 text-white shadow-sm">
              <h2 className="text-lg font-bold">Shipping Options</h2>
              <p className="mt-1 text-sm leading-6 text-white/85">
                Manage static shipping methods shown during checkout. These are fixed rates,
                not live carrier calculations.
              </p>
            </div>

            {shippingMethods.map((method) => {
              const draft = shippingDrafts[method.id] || {};
              const enabled = draft.enabled ?? method.enabled;

              return (
                <div key={method.id} className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#5F554C]">
                        {draft.display_label ?? method.display_label}
                      </p>
                      <p className="text-xs text-gray-400">{method.name}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateShippingDraft(method.id, {
                          enabled: !enabled,
                        })
                      }
                      className={`rounded-2xl border px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${enabled
                        ? "border-[#A79B8E] bg-[#A79B8E] text-white"
                        : "border-gray-200 bg-white text-gray-500"
                        }`}
                    >
                      {enabled ? "Enabled" : "Disabled"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="text-xs text-gray-500">
                      Display Label
                      <input
                        className="mt-1 w-full rounded-xl border p-3 text-black"
                        value={draft.display_label ?? method.display_label}
                        onChange={(e) =>
                          updateShippingDraft(method.id, {
                            display_label: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="text-xs text-gray-500">
                      Price
                      <input
                        type="number"
                        step="0.01"
                        className="mt-1 w-full rounded-xl border p-3 text-black"
                        value={draft.price ?? method.price}
                        onChange={(e) =>
                          updateShippingDraft(method.id, {
                            price: Number(e.target.value || 0),
                          })
                        }
                      />
                    </label>

                    <label className="text-xs text-gray-500">
                      Sort Order
                      <input
                        type="number"
                        className="mt-1 w-full rounded-xl border p-3 text-black"
                        value={draft.sort_order ?? method.sort_order}
                        onChange={(e) =>
                          updateShippingDraft(method.id, {
                            sort_order: Number(e.target.value || 0),
                          })
                        }
                      />
                    </label>

                    <label className="text-xs text-gray-500">
                      Logo URL Optional
                      <input
                        className="mt-1 w-full rounded-xl border p-3 text-black"
                        value={draft.logo_url ?? method.logo_url ?? ""}
                        onChange={(e) =>
                          updateShippingDraft(method.id, {
                            logo_url: e.target.value,
                          })
                        }
                        placeholder="/usps.png, /ups.png, /fedex.png"
                      />
                    </label>

                    <label className="text-xs text-gray-500 sm:col-span-2">
                      Description
                      <textarea
                        className="mt-1 min-h-[90px] w-full rounded-xl border p-3 text-black"
                        value={draft.description ?? method.description ?? ""}
                        onChange={(e) =>
                          updateShippingDraft(method.id, {
                            description: e.target.value,
                          })
                        }
                        placeholder="Lower rate. Longer shipping time."
                      />
                    </label>
                  </div>

                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => saveShippingMethod(method.id)}
                      disabled={!shippingDrafts[method.id]}
                      className={`flex h-11 w-32 items-center justify-center rounded-2xl border text-sm font-semibold transition-all active:scale-95 ${shippingDrafts[method.id]
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "border-gray-200 bg-gray-50 text-gray-400"
                        }`}
                    >
                      Save
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setShippingDrafts((current) => {
                          const copy = { ...current };
                          delete copy[method.id];
                          return copy;
                        })
                      }
                      disabled={!shippingDrafts[method.id]}
                      className="flex h-11 w-32 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-sm font-semibold text-red-600 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}

          </div>
        )}



        {editingProductNameId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 px-4 py-6 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-[28px] border border-[#E6E0D8] bg-white p-5 shadow-2xl">
              <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#E6E0D8] pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Edit Product Name
                  </p>

                  <h2 className="mt-1 text-2xl font-bold text-[#5F554C]">
                    Product Name
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-[#6F655C]">
                    This updates the parent product name for every variant under this product.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeProductNameEditModal}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D8D1C8] bg-white text-xl font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                  aria-label="Close product name editor"
                >
                  ×
                </button>
              </div>

              <label className="block text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                Product Name
                <input
                  type="text"
                  value={productNameDraft}
                  onChange={(e) => setProductNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      saveProductNameEdit();
                    }
                  }}
                  className="mt-2 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none transition focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                  placeholder="Example: PT-141"
                  autoFocus
                />
              </label>

              <div className="mt-4 rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-4 text-sm leading-6 text-[#6F655C]">
                Product name change will affect all variants under this Product.
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={closeProductNameEditModal}
                  className="rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={saveProductNameEdit}
                  disabled={savingProductName}
                  className="rounded-full bg-[#A79B8E] py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 disabled:opacity-60"
                >
                  {savingProductName ? "Saving..." : "Save Name"}
                </button>
              </div>
            </div>
          </div>
        )}

        {editingOrderId && editOrderDraft && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 px-4 py-6 backdrop-blur-[2px]">
            <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-[#E6E0D8] bg-white p-5 shadow-2xl">
              <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#E6E0D8] pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Edit Order
                  </p>

                  <h2 className="mt-1 text-2xl font-bold text-[#5F554C]">
                    Customer & Shipping Details
                  </h2>

                  <p className="mt-1 text-sm leading-6 text-[#6F655C]">
                    Update customer information, payment method, or shipping method.
                    This does not change products or inventory.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeOrderEditModal}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D8D1C8] bg-white text-[#7F756B] shadow-sm transition hover:bg-[#F8F5F1] active:scale-95"
                >
                  ×
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                  Customer Name
                  <input
                    className="mt-1 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    value={editOrderDraft.customer_name}
                    onChange={(e) =>
                      updateOrderEditDraft({
                        customer_name: e.target.value,
                      })
                    }
                  />
                </label>

                <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                  Customer Email
                  <input
                    className="mt-1 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    value={editOrderDraft.customer_email}
                    onChange={(e) =>
                      updateOrderEditDraft({
                        customer_email: e.target.value,
                      })
                    }
                  />
                </label>

                <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                  Phone
                  <input
                    className="mt-1 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    value={editOrderDraft.customer_phone}
                    onChange={(e) =>
                      updateOrderEditDraft({
                        customer_phone: e.target.value,
                      })
                    }
                  />
                </label>

                <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                  Payment Method
                  <select
                    className="mt-1 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-bold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    value={editOrderDraft.payment_method}
                    onChange={(e) =>
                      updateOrderEditDraft({
                        payment_method: e.target.value,
                      })
                    }
                  >
                    <option value="">Select payment method</option>

                    {paymentMethods.map((method) => (
                      <option key={method.id} value={method.name}>
                        {method.display_label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188] sm:col-span-2">
                  Customer Address
                  <textarea
                    className="mt-1 min-h-[100px] w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold leading-6 text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    value={editOrderDraft.customer_address}
                    onChange={(e) =>
                      updateOrderEditDraft({
                        customer_address: e.target.value,
                      })
                    }
                  />
                </label>

                <label className="text-xs font-bold uppercase tracking-wide text-[#9A9188] sm:col-span-2">
                  Shipping Method
                  <select
                    className="mt-1 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-bold text-[#5F554C] outline-none focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                    disabled={editOrderDraft.shipping_discount_amount > 0}
                    value={editOrderDraft.shipping_method}
                    onChange={(e) => handleEditShippingChange(e.target.value)}
                  >
                    <option value="">No shipping selected</option>

                    {shippingMethods.map((method) => (
                      <option key={method.id} value={method.name}>
                        {method.display_label} — {formatCurrency(Number(method.price || 0))}
                      </option>
                    ))}
                  </select>
                  {editOrderDraft.shipping_discount_amount > 0 && (
                    <span className="mt-1 block normal-case">Shipping is locked to the method covered by this promo.</span>
                  )}
                </label>
              </div>

              <div className="mt-5 rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-4">
                {editOrderDraft.shipping_discount_amount > 0 && <p className="mb-3 text-sm text-green-700">
                  {editOrderDraft.promo_code} · Free shipping −{formatCurrency(editOrderDraft.shipping_discount_amount)}
                </p>}
                {editOrderDraft.discount_amount > 0 && <p className="mb-3 text-sm text-green-700">
                  {editOrderDraft.promo_code} · Discount −{formatCurrency(editOrderDraft.discount_amount)}
                </p>}
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Subtotal
                    </p>
                    <p className="mt-1 text-lg font-bold text-[#5F554C]">
                      {formatCurrency(editOrderDraft.subtotal)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      Shipping
                    </p>
                    <p className="mt-1 text-lg font-bold text-[#5F554C]">
                      {formatCurrency(editOrderDraft.shipping_price)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9A9188]">
                      New Total
                    </p>
                    <p className="mt-1 text-lg font-bold text-green-700">
                      {formatCurrency(editOrderDraft.total)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={closeOrderEditModal}
                  className="rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={saveOrderEdit}
                  disabled={savingOrderEdit}
                  className="rounded-full bg-[#A79B8E] py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 disabled:opacity-60"
                >
                  {savingOrderEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
