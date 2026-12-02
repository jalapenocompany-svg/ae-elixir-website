"use client";
import CheckoutAcknowledgment from "@/components/CheckoutAcknowledgment";
import { CHECKOUT_ACK_VERSION } from "@/lib/checkout-acknowledgment";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import SiteHeader from "@/components/SiteHeader";
import AgeGate from "@/components/AgeGate";
import StorefrontAds from "@/components/StorefrontAds";
import { promotionSavingsLabel } from "@/lib/promotions";
import { useCheckoutPromotion } from "@/lib/useCheckoutPromotion";
import PayPalSandboxButtons from "@/components/PayPalSandboxButtons";

type Product = {
  id: number;
  product_code: string;
  name: string;
  category?: string;
  stock_quantity?: number;
  low_stock_threshold?: number;
  visible_when_out_of_stock?: boolean;
  show_protocol_button?: boolean;
  show_coa_button?: boolean;
  show_kit_button?: boolean;
  cost_per_unit?: number;
  cost_per_unit_at_sale?: number;
  profit_per_unit_at_sale?: number;
  total_cost_at_sale?: number;
  total_profit_at_sale?: number;
  prices: {
    zone1: number;
    zone2: number;
  };
  image: string;

  variants?: {
    label: string;
    product_code: string;
    cost_per_unit?: number;
    image: string;
    prices: {
      zone1: number;
      zone2: number;
    };
    theme?: {
      light: string;
      border: string;
      text: string;
    };
    description?: string;
    kitItems?: string[];
    stock_quantity?: number;
    low_stock_threshold?: number;
    visible_when_out_of_stock?: boolean;
    protocolImages?: {
      protocol: string;
      coa: string;
    };
    coaList?: CoaEntry[];
  }[];

  kitItems: string[];
  protocolImages: {
    protocol: string;
    coa: string;
  };

  coaList?: CoaEntry[];


  description: string;
  theme: {
    light: string;
    border: string;
    text: string;
  };
};

type CoaEntry = {
  name: string;
  date: string;
  purity: string;
  imageUrl: string;
};


type DbProductVariant = {
  id: string;
  product_id: string;
  product_code: string;
  label: string;
  image_url: string | null;
  price_zone1: number;
  price_zone2: number;
  stock_quantity: number;
  low_stock_threshold: number;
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
};

type DbProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  active: boolean;
  show_kit_button: boolean;
  show_protocol_button: boolean;
  show_coa_button: boolean;
  sort_order: number;
  product_variants: DbProductVariant[];
};


type SiteSettings = {
  site_name: string;
  logo_url: string | null;
  contact_email: string | null;
  whatsapp_number: string | null;
  tiktok_url: string | null;
  footer_text: string | null;
  show_reference_code: boolean;
  default_seller_code: string | null;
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

type CartItem = Product & {
  quantity: number;
  price: number;
};

type InventoryItem = {
  product_code: string;
  stock_quantity: number;
  low_stock_threshold: number;
  active: boolean;
  visible_when_out_of_stock: boolean;
};

type LocalOrder = {
  id: string;
  orderNumber: string;
  seller: string;
  subtotal?: number;
  shippingPrice?: number;
  shippingMethod?: string;
  promoCode?: string | null;
  discountAmount?: number;
  shippingDiscountAmount?: number;
  total: number;
  paymentMethod: string;
  createdAt: string;
  items: CartItem[];
};

const fallbackProducts: Product[] = [


];




const STORE_REFERENCE_CODE = "AEELIXIR";
const STAFF_SHIPPING_UNLOCK_CODE = "PICKUP26";

const STAFF_ONLY_SHIPPING_NAMES = [
  "local-pickup",
  "local-delivery",
  "local-delivery-pickup",
];

export default function ShopClient({ seller, referredBy, referralCode }: { seller?: string; referredBy?: string; referralCode?: string }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productSearch, setProductSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedKit, setSelectedKit] = useState<Product | null>(null);
  const [showProductFilters, setShowProductFilters] = useState(false);
  const [selectedProtocol, setSelectedProtocol] = useState<Product | null>(null);

  const [selectedVariants, setSelectedVariants] = useState<
    Record<number, number>
  >({});

  const [protocolTab, setProtocolTab] = useState<"protocol" | "coa">("protocol");
  const [selectedCoaImageUrl, setSelectedCoaImageUrl] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState<any[]>([]);
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressSuggestionsOpen, setAddressSuggestionsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [recentOrdersOpen, setRecentOrdersOpen] = useState(false);
  const [recentOrders, setRecentOrders] = useState<LocalOrder[]>([]);
  const [orderNotice, setOrderNotice] = useState("");
  const [paypalSandboxOrder, setPaypalSandboxOrder] = useState<{ id: string; total: number } | null>(null);
  const [showEmailReminder, setShowEmailReminder] = useState(false);
  const [whatsAppUrl, setWhatsAppUrl] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [submittedDiscount, setSubmittedDiscount] = useState<{ code: string; amount: number; total: number; label: string } | null>(null);
  const [submittedPaymentMethod, setSubmittedPaymentMethod] =
    useState<PaymentMethod | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOrderReviewModal, setShowOrderReviewModal] = useState(false);
  const [validSellerCode, setValidSellerCode] = useState("");
  const [showReferenceCode, setShowReferenceCode] = useState(false);
  const [priceZone, setPriceZone] = useState<"zone1" | "zone2">("zone1");
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [shippingStatus, setShippingStatus] = useState<"loading" | "ready" | "error">("loading");
  const [shippingRetry, setShippingRetry] = useState(0);
  const [selectedShippingMethodId, setSelectedShippingMethodId] = useState("");


  const [form, setForm] = useState({
    fullName: "",
    address1: "",
    address2: "",
    city: "",
    state: "",
    zip: "",
    email: "",
    phone: "",
    paymentMethod: "",
  });

  const [shippingUnlockClicks, setShippingUnlockClicks] = useState(0);
  const [showShippingCodeModal, setShowShippingCodeModal] = useState(false);
  const [shippingUnlockCode, setShippingUnlockCode] = useState("");
  const [staffShippingUnlocked, setStaffShippingUnlocked] = useState(false);




  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const selectedShippingMethod = shippingMethods.find(
    (method) => method.id === selectedShippingMethodId
  );

  const visibleShippingMethods = shippingMethods.filter((method) => {
    const methodName = method.name.toLowerCase();

    const isStaffOnly =
      STAFF_ONLY_SHIPPING_NAMES.includes(methodName) ||
      methodName.includes("pickup") ||
      methodName.includes("local");

    if (isStaffOnly) {
      return staffShippingUnlocked;
    }

    return true;
  });

  const shippingPrice = Number(selectedShippingMethod?.price || 0);
  const promotion = useCheckoutPromotion(cart);
  const checkoutSubtotal = promotion.quote?.subtotal ?? cartSubtotal;
  const discountAmount = promotion.quote?.discount_amount ?? 0;
  const freeShipping = promotion.quote?.discount_type === "free_shipping" || promotion.quote?.includes_free_shipping === true;
  const eligibleShippingMethod = promotion.quote?.eligible_shipping_method;
  const shippingMethodMatches = !eligibleShippingMethod || selectedShippingMethod?.name === eligibleShippingMethod;
  const eligibleShippingLabel = shippingMethods.find((method) => method.name === eligibleShippingMethod)?.display_label
    || "the eligible shipping method";
  const shippingDiscountAmount = freeShipping && shippingMethodMatches ? Math.max(0, shippingPrice) : 0;
  const freeShippingMessage = eligibleShippingMethod
    ? `This code covers ${eligibleShippingLabel} only. Choose that method or remove the code to continue.`
    : "Select a paid shipping method or remove the free-shipping code to continue.";
  const cartTotal = checkoutSubtotal - discountAmount + shippingPrice - shippingDiscountAmount;

  useEffect(() => {
    const savedCart = localStorage.getItem("pepmistry_cart");

    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
      } catch {
        localStorage.removeItem("pepmistry_cart");
      }
    }
  }, []);


  useEffect(() => {
    localStorage.setItem("pepmistry_cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    async function loadSiteSettings() {
      const { data: settingsData } = await supabase
        .from("site_settings")
        .select(
          "site_name, logo_url, contact_email, whatsapp_number, tiktok_url, footer_text, show_reference_code, default_seller_code"
        )
        .limit(1)
        .single();

      if (settingsData) {
        setSiteSettings(settingsData);
      }
    }

    async function loadPaymentMethods() {
      const { data: paymentData, error: paymentError } = await supabase
        .from("payment_methods")
        .select("*")
        .eq("enabled", true)
        .order("sort_order", { ascending: true });

      if (paymentError) {
        console.error("PAYMENT METHODS ERROR:", paymentError);
      } else {
        const methods = paymentData || [];
        if (process.env.NEXT_PUBLIC_PAYPAL_SANDBOX_ENABLED === "true" && process.env.NEXT_PUBLIC_PAYPAL_SANDBOX_CLIENT_ID) {
          methods.push({ id: "paypal-sandbox-preview", name: "paypal_sandbox", display_label: "PayPal (Sandbox)", enabled: true, account_value: null, instructions: null, theme_light: null, theme_border: null, theme_text: null, sort_order: 9999 });
        }
        setPaymentMethods(methods);
      }
    }

    void loadSiteSettings();
    void loadPaymentMethods();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 12000);

    async function loadShippingMethods() {
      try {
        const { data, error } = await supabase
          .from("shipping_methods")
          .select("*")
          .eq("enabled", true)
          .order("sort_order", { ascending: true })
          .abortSignal(controller.signal);

        if (!active) return;
        if (error) throw error;

        const methods = data || [];
        setShippingMethods(methods);
        setSelectedShippingMethodId((current) =>
          methods.some((method) => method.id === current) ? current : "",
        );
        setShippingStatus("ready");
      } catch (error) {
        if (!active) return;
        console.error("SHIPPING METHODS ERROR:", error);
        setShippingStatus("error");
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void loadShippingMethods();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [shippingRetry]);

  useEffect(() => {
    async function loadInitialData() {
      setValidSellerCode(STORE_REFERENCE_CODE);
      setShowReferenceCode(false);
      setPriceZone("zone1");

      const { data: inventoryData, error: inventoryError } = await supabase
        .from("inventory")
        .select(
          "product_code, stock_quantity, low_stock_threshold, active, visible_when_out_of_stock"
        );



      const { data: productRows, error: productError } = await supabase
        .from("products")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true });

      if (productError) {
        console.error("PRODUCT LOAD ERROR:", productError);
        setProductsLoading(false);
        return;
      }

      const { data: variantRows, error: variantError } = await supabase
        .from("product_variants")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true });

      if (variantError) {
        console.error("VARIANT LOAD ERROR:", variantError);
        return;
      }

      console.log("PRODUCT ROWS:", productRows);
      console.log("VARIANT ROWS:", variantRows);

      const mappedProducts: Product[] = (productRows || [])
        .map((product: any, index: number) => {
          const displayVariants = (variantRows || [])
            .filter((variant: any) => {
              if (variant.product_id !== product.id) return false;

              const stock = Number(variant.stock_quantity || 0);
              const showIfOut = variant.visible_when_out_of_stock !== false;

              if (stock <= 0 && !showIfOut) return false;

              return true;
            })
            .sort((a: any, b: any) => Number(a.sort_order || 0) - Number(b.sort_order || 0));

          const firstVariant = displayVariants[0];

          if (!firstVariant) return null;

          return {
            id: Number(product.sort_order || index + 1),
            product_code: firstVariant.product_code,
            name: product.name,
            category: product.category || "Other",
            show_protocol_button: product.show_protocol_button !== false,
            show_coa_button: product.show_coa_button !== false,
            show_kit_button: product.show_kit_button !== false,
            prices: {
              zone1: Number(firstVariant.price_zone1 || 0),
              zone2: Number(firstVariant.price_zone2 || 0),
            },
            image: firstVariant.image_url || "/placeholder.png",

            variants: displayVariants.map((variant: any) => ({
              label: variant.label,
              product_code: variant.product_code,
              image: variant.image_url || "/placeholder.png",
              prices: {
                zone1: Number(variant.price_zone1 || 0),
                zone2: Number(variant.price_zone2 || 0),
              },
              theme: {
                light: variant.theme_light || "bg-gray-50",
                border: variant.theme_border || "border-gray-200",
                text: variant.theme_text || "text-gray-700",
              },
              description: variant.kit_description || product.description || "",
              kitItems: Array.isArray(variant.kit_items) ? variant.kit_items : [],
              stock_quantity: Number(variant.stock_quantity || 0),
              low_stock_threshold: Number(variant.low_stock_threshold || 5),
              cost_per_unit: Number(variant.cost_per_unit || 0),
              visible_when_out_of_stock: Boolean(
                variant.visible_when_out_of_stock
              ),
              protocolImages: {
                protocol: variant.protocol_image_url || "",
                coa: variant.coa_image_url || "",
              },
              coaList: getCoaListFromVariant(variant),
            })),

            protocolImages: {
              protocol: firstVariant.protocol_image_url || "",
              coa: firstVariant.coa_image_url || "",
            },
            coaList: getCoaListFromVariant(firstVariant),

            description: firstVariant.kit_description || product.description || "",
            theme: {
              light: firstVariant.theme_light || "bg-gray-50",
              border: firstVariant.theme_border || "border-gray-200",
              text: firstVariant.theme_text || "text-gray-700",
            },
            kitItems: Array.isArray(firstVariant.kit_items)
              ? firstVariant.kit_items
              : [],
          };
        })
        .filter(Boolean) as Product[];

      console.log("MAPPED DB PRODUCTS:", mappedProducts);

      setProducts(mappedProducts);
      setProductsLoading(false);



      if (inventoryError) {
        console.error(inventoryError);
        return;
      }

      setInventory(inventoryData || []);
    }

    loadInitialData();
  }, []);

  function addToCart(product: Product & { price: number }) {
    const availableStock = Number(product.stock_quantity ?? 0);

    if (availableStock <= 0) {
      alert("This item is currently out of stock.");
      return;
    }

    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);

      if (existing) {
        if (existing.quantity >= availableStock) {
          alert(`Only ${availableStock} available in stock.`);
          return current;
        }

        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: Math.min(item.quantity + 1, availableStock) }
            : item
        );
      }

      return [
        ...current,
        {
          ...product,
          stock_quantity: availableStock,
          quantity: 1,
        },
      ];
    });

    setCartOpen(true);
  }





  function changeQuantity(productId: number, amount: number) {
    setCart((current) =>
      current
        .map((item) => {
          if (item.id !== productId) return item;

          const availableStock = Number(item.stock_quantity ?? 0);
          const nextQuantity = item.quantity + amount;

          if (nextQuantity > availableStock) {
            alert(`Only ${availableStock} available in stock.`);
            return item;
          }

          return {
            ...item,
            quantity: nextQuantity,
          };
        })
        .filter((item) => item.quantity > 0)
    );
  }

  function removeFromCart(productId: number) {
    setCart((current) => current.filter((item) => item.id !== productId));
  }

  function saveOrderLocally(orderData: LocalOrder) {
    const existingOrders = JSON.parse(
      localStorage.getItem("pepmistry_recent_orders") || "[]"
    );

    localStorage.setItem(
      "pepmistry_recent_orders",
      JSON.stringify([orderData, ...existingOrders].slice(0, 10))
    );
  }

  function openRecentOrders() {
    const savedOrders = JSON.parse(
      localStorage.getItem("pepmistry_recent_orders") || "[]"
    );

    setRecentOrders(savedOrders);
    setMenuOpen(false);
    setRecentOrdersOpen(true);
  }


  async function deductInventory() {
    for (const item of cart) {
      const { data, error } = await supabase
        .from("product_variants")
        .select("stock_quantity")
        .eq("product_code", item.product_code)
        .single();

      if (error || !data) {
        throw new Error(`Product variant not found: ${item.name}`);
      }

      const currentStock = Number(data.stock_quantity || 0);

      if (item.quantity > currentStock) {
        throw new Error(
          `Only ${currentStock} available for ${item.name}. Please update your cart.`
        );
      }

      const newStock = currentStock - item.quantity;

      const { error: updateError } = await supabase
        .from("product_variants")
        .update({ stock_quantity: newStock })
        .eq("product_code", item.product_code);

      if (updateError) {
        throw new Error(`Could not update stock for ${item.name}`);
      }
    }
  }


  async function refreshProductStockCounts() {
    const { data, error } = await supabase
      .from("product_variants")
      .select(
        "product_code, stock_quantity, low_stock_threshold, visible_when_out_of_stock"
      )
      .eq("active", true);

    if (error) {
      console.error("Could not refresh stock counts:", error);
      return;
    }

    const stockByCode = new Map(
      (data || []).map((variant: any) => [
        variant.product_code,
        {
          stock_quantity: Number(variant.stock_quantity || 0),
          low_stock_threshold: Number(variant.low_stock_threshold || 5),
          cost_per_unit: Number(variant.cost_per_unit || 0),
          visible_when_out_of_stock: Boolean(
            variant.visible_when_out_of_stock
          ),
        },
      ])
    );

    setProducts((currentProducts) =>
      currentProducts.map((product) => {
        const updatedVariants = product.variants?.map((variant) => {
          const updatedStock = stockByCode.get(variant.product_code);

          if (!updatedStock) {
            return variant;
          }

          return {
            ...variant,
            stock_quantity: updatedStock.stock_quantity,
            low_stock_threshold: updatedStock.low_stock_threshold,
            visible_when_out_of_stock:
              updatedStock.visible_when_out_of_stock,
          };
        });

        const firstVariant = updatedVariants?.[0];

        return {
          ...product,
          variants: updatedVariants,
          stock_quantity:
            firstVariant?.stock_quantity ?? product.stock_quantity,
          low_stock_threshold:
            firstVariant?.low_stock_threshold ??
            product.low_stock_threshold,
          visible_when_out_of_stock:
            firstVariant?.visible_when_out_of_stock ??
            product.visible_when_out_of_stock,
        };
      })
    );
  }


  async function searchAddressSuggestions(value: string) {
    setForm((current) => ({
      ...current,
      address1: value,
    }));

    if (value.length < 4) {
      setAddressSuggestions([]);
      setAddressSuggestionsOpen(false);
      return;
    }

    const apiKey = process.env.NEXT_PUBLIC_GEOAPIFY_KEY;

    if (!apiKey) {
      setAddressSuggestions([]);
      setAddressSuggestionsOpen(false);
      return;
    }

    setAddressLoading(true);
    setAddressSuggestionsOpen(true);

    try {
      const response = await fetch(
        `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
          value
        )}&filter=countrycode:us&limit=5&apiKey=${apiKey}`
      );

      const data = await response.json();
      setAddressSuggestions(data.features || []);
      setAddressSuggestionsOpen(true);
    } catch (error) {
      console.error(error);
      setAddressSuggestions([]);
      setAddressSuggestionsOpen(false);
    } finally {
      setAddressLoading(false);
    }
  }

  function selectAddressSuggestion(suggestion: any) {
    const properties = suggestion.properties || {};

    const address1 =
      properties.address_line1 ||
      [properties.housenumber, properties.street].filter(Boolean).join(" ") ||
      String(properties.formatted || "").split(",")[0] ||
      "";

    const city =
      properties.city ||
      properties.town ||
      properties.village ||
      properties.municipality ||
      "";

    const state = properties.state_code || properties.state || "";
    const zip = properties.postcode || "";

    setForm((current) => ({
      ...current,
      address1,
      address2: current.address2,
      city,
      state,
      zip,
    }));

    setAddressSuggestions([]);
    setAddressSuggestionsOpen(false);
  }

  function buildCustomerAddress() {
    const streetLine = [form.address1.trim(), form.address2.trim()]
      .filter(Boolean)
      .join(" ");

    const cityStateZip = [
      form.city.trim(),
      form.state.trim(),
      form.zip.trim(),
    ]
      .filter(Boolean)
      .join(" ");

    return [streetLine, cityStateZip, "United States"]
      .filter(Boolean)
      .join(", ");
  }


  const [checkoutAcknowledged, setCheckoutAcknowledged] = useState(false);

  function openOrderReviewModal() {
    setCheckoutAcknowledged(false);
    if (!promotion.ready) {
      alert(promotion.error || "Please wait while your order total is verified.");
      return;
    }
    if (cart.length === 0) {
      alert("Your cart is empty.");
      return;
    }

    if (
      !form.fullName ||
      !form.address1 ||
      !form.city ||
      !form.state ||
      !form.zip ||
      !form.email ||

      !form.phone ||
      !selectedShippingMethod ||
      !form.paymentMethod
    ) {
      alert(
        "Please complete all checkout fields, select a shipping method, and select a payment method."
      );
      return;
    }

    const cleanEmail = form.email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      alert("Please enter a valid email address before placing your order.");
      return;
    }

    setAddressSuggestions([]);
    setAddressSuggestionsOpen(false);
    if (freeShipping && shippingDiscountAmount <= 0) {
      alert(freeShippingMessage);
      return;
    }

    setShowOrderReviewModal(true);
  }

  async function handleOrderSubmit() {
    if (isSubmitting || !promotion.ready) return;
    if (!checkoutAcknowledged) { alert("Please review and confirm the required acknowledgments."); return; }
    if (freeShipping && shippingDiscountAmount <= 0) {
      alert(freeShippingMessage);
      return;
    }
    const customerAddress = buildCustomerAddress();

    setIsSubmitting(true);


    const orderItemsWithMargins = cart.map((item) => {
      const price = Number(item.price || 0);
      const quantity = Number(item.quantity || 0);
      const cost = Number(item.cost_per_unit || 0);
      const lineTotal = price * quantity;
      const profitPerUnit = price - cost;

      return {
        id: item.id,
        product_code: item.product_code,
        name: item.name,
        price,
        quantity,
        line_total: lineTotal,
        cost_per_unit_at_sale: cost,
        profit_per_unit_at_sale: profitPerUnit,
        total_cost_at_sale: cost * quantity,
        total_profit_at_sale: profitPerUnit * quantity,
      };
    });

    const orderPayload = {
      checkout_acknowledgment: { version: CHECKOUT_ACK_VERSION, payment: true, supplies: true, eligibility: true },
      seller_code: validSellerCode || defaultSellerCode,
      customer_name: form.fullName,
      customer_address: customerAddress,
      customer_email: form.email,
      customer_phone: form.phone,
      payment_method: form.paymentMethod,
      items: orderItemsWithMargins,
      subtotal: checkoutSubtotal,
      shipping_method: selectedShippingMethod?.name || "",
      shipping_label: selectedShippingMethod?.display_label || "",
      shipping_description: selectedShippingMethod?.description || "",
      shipping_price: shippingPrice,
      total: cartTotal,
      ...(referralCode ? { referral_code: referralCode } : {}),
      ...(promotion.quote ? { promo_code: promotion.quote.code } : {}),
      ...(freeShipping ? { shipping_discount_amount: shippingDiscountAmount } : {}),
    };

    const { data, error } = await supabase
      .from("orders")
      .insert(orderPayload)
      .select(freeShipping ? "id, subtotal, discount_amount, shipping_discount_amount, promo_code, total"
        : promotion.quote ? "id, subtotal, discount_amount, promo_code, total" : "id")
      .single()
      .overrideTypes<{ id: string; subtotal?: number; discount_amount?: number; shipping_discount_amount?: number; promo_code?: string; total?: number }, { merge: false }>();

    if (error) {
      console.error(error);
      alert(error.message);
      if (promotion.appliedCode) {
        promotion.refresh();
        setShowOrderReviewModal(false);
      }
      setIsSubmitting(false);
      return;
    }


    try {
      await deductInventory();
      await refreshProductStockCounts();
    } catch (inventoryError) {
      alert(
        inventoryError instanceof Error
          ? inventoryError.message
          : "Order saved, but inventory could not be updated."
      );
    }

    // Use the persisted discount and total for a promoted order.
    const savedSubtotal = Number(data.subtotal ?? checkoutSubtotal);
    const savedShippingPrice = shippingPrice;
    const savedTotal = Number(data.total ?? cartTotal);
    const savedDiscountAmount = Number(data.discount_amount || 0);
    const savedShippingDiscount = Number(data.shipping_discount_amount || 0);
    const savedPromoCode: string | null = data.promo_code || null;
    const savedItems = orderItemsWithMargins;
    const savedSavings = savedDiscountAmount + savedShippingDiscount;
    const savingsLabel = promotionSavingsLabel(savedDiscountAmount, savedShippingDiscount);
    const discountText = savedSavings > 0
      ? `\n${savingsLabel} (${savedPromoCode}): -$${savedSavings.toFixed(2)}` : "";
    const shortOrderNumber = data.id.slice(0, 8).toUpperCase();
    setOrderNumber(shortOrderNumber);
    setSubmittedDiscount(savedPromoCode ? { code: savedPromoCode, amount: savedSavings, total: savedTotal, label: savingsLabel } : null);
    setSubmittedPaymentMethod(selectedPaymentMethod || null);

    if (form.paymentMethod === "paypal_sandbox") {
      saveOrderLocally({
        id: data.id, orderNumber: shortOrderNumber, seller: validSellerCode || "AEELIXIR",
        subtotal: savedSubtotal, promoCode: savedPromoCode, discountAmount: savedDiscountAmount,
        shippingDiscountAmount: savedShippingDiscount, shippingPrice: savedShippingPrice,
        shippingMethod: selectedShippingMethod?.display_label || "", total: savedTotal,
        paymentMethod: "PayPal (Sandbox)", createdAt: new Date().toISOString(),
        items: cart.map((item) => ({ ...item })),
      });
      setPaypalSandboxOrder({ id: data.id, total: savedTotal });
      setOrderNotice("Your order is saved. Complete the PayPal sandbox checkout below to test the approval and confirmation flow.");
      resetCheckoutAfterSuccessfulOrder();
      setIsSubmitting(false);
      return;
    }

    const itemsText = cart
      .map(
        (item) =>
          `${item.quantity}x ${item.name} - $${(
            item.price * item.quantity
          ).toFixed(2)}`
      )
      .join("%0A");

    const message = encodeURIComponent(
      `New AE Elixir Order

Order: #${shortOrderNumber}

Customer:
Name: ${form.fullName}
Phone: ${form.phone}
Email: ${form.email}
Address: ${customerAddress}

Payment: ${selectedPaymentMethod?.display_label || form.paymentMethod}
Shipping: ${selectedShippingMethod?.display_label || ""} - $${savedShippingPrice.toFixed(2)}

Items:
${savedItems
        .map(
          (item) =>
            `${item.quantity}x ${item.name} - $${(
              item.price * item.quantity
            ).toFixed(2)}`
        )
        .join("\n")}

Subtotal: $${savedSubtotal.toFixed(2)}${discountText}
Shipping: $${savedShippingPrice.toFixed(2)}
Total: $${savedTotal.toFixed(2)}`
    );

    const isWhatsAppPayment =
      form.paymentMethod.toLowerCase() === "whatsapp" ||
      selectedPaymentMethod?.name?.toLowerCase() === "whatsapp" ||
      selectedPaymentMethod?.display_label?.toLowerCase() === "whatsapp";

    const orderWhatsAppUrl =
      isWhatsAppPayment && cleanWhatsApp
        ? `https://wa.me/${cleanWhatsApp}?text=${message}`
        : "";

    let orderEmailSent = true;

    try {
      const emailResponse = await fetch("/api/send-order-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: data.id,
          orderNumber: shortOrderNumber,
          customerName: form.fullName,
          customerEmail: form.email,
          paymentMethod: form.paymentMethod,
          paymentMethodLabel:
            selectedPaymentMethod?.display_label || form.paymentMethod,
          paymentAccountValue:
            selectedPaymentMethod?.account_value || "",
          paymentInstructions:
            selectedPaymentMethod?.instructions || "",
          whatsAppUrl: orderWhatsAppUrl,
          items: savedItems,
          subtotal: savedSubtotal,
          promoCode: savedPromoCode,
          discountAmount: savedDiscountAmount,
          shippingDiscountAmount: savedShippingDiscount,
          shippingMethodLabel: selectedShippingMethod?.display_label || "",
          shippingDescription: selectedShippingMethod?.description || "",
          shippingPrice: savedShippingPrice,
          total: savedTotal,
        }),
      });

      const emailResult = await emailResponse.json().catch(() => null);

      if (!emailResponse.ok) {
        orderEmailSent = false;
        console.error("Order email failed:", emailResult);
      }
    } catch (emailError) {
      orderEmailSent = false;
      console.error("Order email request error:", emailError);
    }

    saveOrderLocally({
      id: data.id,
      orderNumber: shortOrderNumber,
      seller: validSellerCode || "AEELIXIR",
      subtotal: savedSubtotal,
      promoCode: savedPromoCode,
      discountAmount: savedDiscountAmount,
      shippingDiscountAmount: savedShippingDiscount,
      shippingPrice: savedShippingPrice,
      shippingMethod: selectedShippingMethod?.display_label || "",
      total: savedTotal,
      paymentMethod: form.paymentMethod,
      createdAt: new Date().toISOString(),
      items: cart.map((item) => {
        const marginItem = savedItems.find(
          (orderItem) => orderItem.id === item.id
        );

        return {
          ...item,
          cost_per_unit_at_sale: marginItem?.cost_per_unit_at_sale ?? 0,
          profit_per_unit_at_sale: marginItem?.profit_per_unit_at_sale ?? 0,
          total_cost_at_sale: marginItem?.total_cost_at_sale ?? 0,
          total_profit_at_sale: marginItem?.total_profit_at_sale ?? 0,
        };
      }),
    });

    if (isWhatsAppPayment) {
      setShowEmailReminder(false);
      setWhatsAppUrl(orderWhatsAppUrl);
      setOrderNotice(
        orderWhatsAppUrl
          ? orderEmailSent
            ? "Order saved. Tap below to open WhatsApp and send your order."
            : "Order saved. Tap below to open WhatsApp and send your order. The email confirmation could not be sent."
          : orderEmailSent
            ? "Order saved, but WhatsApp contact is not configured."
            : "Order saved, but WhatsApp contact is not configured and the email confirmation could not be sent."
      );
      resetCheckoutAfterSuccessfulOrder();
      setIsSubmitting(false);
      return;
    }

    setWhatsAppUrl("");
    setShowEmailReminder(orderEmailSent);
    setOrderNotice(
      orderEmailSent
        ? "Order saved. Your order confirmation and payment instructions have been sent to your email address."
        : "Order saved, but the confirmation email could not be sent. Please contact support if you need a copy of your order."
    );
    resetCheckoutAfterSuccessfulOrder();
    setIsSubmitting(false);
  }

  function resetCheckoutAfterSuccessfulOrder() {
    promotion.remove();
    setCart([]);
    localStorage.removeItem("pepmistry_cart");

    setForm({
      fullName: "",
      address1: "",
      address2: "",
      city: "",
      state: "",
      zip: "",
      email: "",
      phone: "",
      paymentMethod: "",
    });

    setSelectedShippingMethodId("");

    setAddressSuggestions([]);
    setCheckoutOpen(false);
    setCartOpen(false);
  }


  function getCoaListFromVariant(variant: any): CoaEntry[] {
    if (Array.isArray(variant.coa_list) && variant.coa_list.length > 0) {
      return variant.coa_list
        .filter((coa: any) => coa?.imageUrl)
        .map((coa: any) => ({
          name: String(coa.name || "Certificate of Analysis"),
          date: String(coa.date || ""),
          purity: String(coa.purity || ""),
          imageUrl: String(coa.imageUrl || ""),
        }));
    }

    if (variant.coa_image_url) {
      return [
        {
          name: "Certificate of Analysis",
          date: "",
          purity: "",
          imageUrl: variant.coa_image_url,
        },
      ];
    }

    return [];
  }

  const defaultSellerCode = siteSettings?.default_seller_code || "";
  const cleanWhatsApp = (siteSettings?.whatsapp_number || "").replace(/\D/g, "");
  const logoUrl = siteSettings?.logo_url || "/logo.png";
  const siteName = siteSettings?.site_name || "Peptide Shop";

  const selectedPaymentMethod = paymentMethods.find(
    (method) => method.name === form.paymentMethod
  );

  const visibleProducts = products.filter((product) => {
    const selectedVariantIndex = selectedVariants[product.id] ?? 0;
    const activeVariant = product.variants?.[selectedVariantIndex];

    const stock =
      activeVariant?.stock_quantity ?? product.stock_quantity ?? 0;

    const visibleWhenOut =
      activeVariant?.visible_when_out_of_stock ??
      product.visible_when_out_of_stock ??
      true;

    return stock > 0 || visibleWhenOut;
  });

  const availableCategories = [
    "All",
    ...Array.from(
      new Set(
        visibleProducts
          .map((product) => product.category || "Other")
          .filter(Boolean)
      )
    ),
  ];

  const filteredProducts = visibleProducts.filter((product) => {
    const cleanSearch = productSearch.trim().toLowerCase();

    const matchesSearch =
      cleanSearch.length === 0 ||
      product.name.toLowerCase().includes(cleanSearch) ||
      product.product_code.toLowerCase().includes(cleanSearch) ||
      product.variants?.some((variant) =>
        `${variant.label} ${variant.product_code}`
          .toLowerCase()
          .includes(cleanSearch)
      );

    const matchesCategory =
      selectedCategory === "All" ||
      (product.category || "Other") === selectedCategory;



    return matchesSearch && matchesCategory;
  });

  const selectedKitNameLower = (selectedKit?.name || "").toLowerCase();
  const selectedKitCategoryLower = (selectedKit?.category || "").toLowerCase();

  const selectedKitSizeMatch = (selectedKit?.name || "").match(
    /(\d+(?:\.\d+)?\s*(?:mL|ml|ML|mg|MG))/i
  );

  const selectedKitSizeLabel = selectedKitSizeMatch
    ? selectedKitSizeMatch[1].replace(/\s+/g, "")
    : "";

  const isBacWaterInfo =
    selectedKitNameLower.includes("bac") ||
    selectedKitNameLower.includes("bacteriostatic");

  const isSyringeInfo =
    selectedKitNameLower.includes("syringe") ||
    selectedKitCategoryLower.includes("supplies");

  const showRequiredNotIncluded =
    Boolean(selectedKit) && !isBacWaterInfo && !isSyringeInfo;

  const whatsIncludedItems: string[] =
    selectedKit?.kitItems && selectedKit.kitItems.length > 0
      ? selectedKit.kitItems
      : isBacWaterInfo
        ? [
          `1x Bacteriostatic Water${selectedKitSizeLabel ? ` ${selectedKitSizeLabel}` : ""
          } vial`,
        ]
        : isSyringeInfo
          ? ["Selected syringe pack"]
          : ["1x Product vial"];

  const requiredNotIncludedItems: { title: string; note?: string }[] = [
    {
      title: "1x BAC Water",
    },
    {
      title: "Minimum of 10 Syringes",
      note:
        "One syringe will be used to dilute the vial. This syringe is not for dosing. It is used only to reconstitute (dilute) the peptide.",
    },
  ];

  const bacWaterUsageItems: { size: string; usage: string }[] = [
    {
      size: "BAC Water 3mL",
      usage: "Average of 1 vial reconstitution",
    },
    {
      size: "BAC Water 10mL",
      usage: "Average of 5 vial reconstitutions",
    },
    {
      size: "BAC Water 30mL",
      usage: "Average of 15 vial reconstitutions",
    },
  ];



  return (

    <div className="min-h-screen bg-gray-50 text-black">
      <AgeGate />
      <SiteHeader

        showCart={true}
        cartCount={cartCount}
        onCartClick={() => setCartOpen(true)}
        searchExpanded={showProductFilters}
        onSearchClick={() => {
          if(showProductFilters){setProductSearch("");setSelectedCategory("All");}
          setShowProductFilters(!showProductFilters);
        }}
      />

      <main className="px-5 py-6">
        {showReferenceCode && siteSettings?.show_reference_code !== false && (
          <div className="mb-6 text-sm text-gray-500">
            Reference Code:{" "}
            <span className="font-semibold text-black">
              {validSellerCode.toUpperCase()}
            </span>
          </div>
        )}

        {productsLoading && (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-[330px] animate-pulse rounded-3xl bg-white shadow-sm"
              >
                <div className="h-44 rounded-t-3xl bg-gray-100" />
                <div className="space-y-3 p-4">
                  <div className="h-4 w-2/3 rounded bg-gray-100" />
                  <div className="h-8 w-24 rounded-xl bg-gray-100" />
                  <div className="h-4 w-20 rounded bg-gray-100" />
                  <div className="h-10 rounded-full bg-gray-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        <StorefrontAds />

        {!productsLoading && showProductFilters && (
          <div id="product-search-panel" className="mb-5 rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                  Product Search
                </p>
                <p className="mt-1 text-sm font-semibold text-[#6F655C]">
                  Search by name, category, or product strength.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProductSearch("");
                  setSelectedCategory("All");
                  setShowProductFilters(false);
                }}
                aria-label="Close product search"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8D1C8] bg-white text-[#7F756B] transition-all hover:bg-[#F8F5F1] active:scale-95"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M6 6l12 12M18 6 6 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="w-full lg:max-w-md">
                <label className="sr-only">Search products</label>
                <div className="relative">
                  <svg
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A79B8E]"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M10.5 18a7.5 7.5 0 1 1 5.3-2.2L21 21"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>

                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products..."
                    className="w-full rounded-full border border-[#D8D1C8] bg-[#FBFAF8] py-3 pl-11 pr-4 text-base font-semibold text-[#5F554C] outline-none transition focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                  />
                </div>
              </div>

              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-wrap lg:justify-end lg:overflow-visible lg:pb-0">
                {availableCategories.map((category) => {
                  const isActive = selectedCategory === category;

                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition-all active:scale-95 ${isActive
                        ? "border-[#A79B8E] bg-[#A79B8E] text-white shadow-sm"
                        : "border-[#D8D1C8] bg-white text-[#7F756B] hover:bg-[#F8F5F1]"
                        }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            {(productSearch || selectedCategory !== "All") && (
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <p className="font-semibold text-[#8F8276]">
                  Showing {filteredProducts.length} product
                  {filteredProducts.length === 1 ? "" : "s"}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setProductSearch("");
                    setSelectedCategory("All");
                  }}
                  className="font-bold text-[#A79B8E] hover:underline"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        )}


        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredProducts.map((product) => {
            const selectedVariantIndex =
              selectedVariants[product.id] ??
              (product.product_code === "reta-15mg" ? 1 : 0);

            const activeVariant = product.variants?.[selectedVariantIndex];

            const displayImage = activeVariant?.image || product.image;

            const displayPrice =
              activeVariant?.prices?.[priceZone] || product.prices[priceZone];

            const displayCode = activeVariant?.product_code || product.product_code;

            const selectedVariantStock =
              activeVariant?.stock_quantity ?? product.stock_quantity ?? 0;

            const selectedVariantLowThreshold =
              activeVariant?.low_stock_threshold ?? product.low_stock_threshold ?? 5;

            const selectedVariantVisibleWhenOutOfStock =
              activeVariant?.visible_when_out_of_stock ??
              product.visible_when_out_of_stock ??
              true;

            const stock = selectedVariantStock;
            const lowThreshold = selectedVariantLowThreshold;
            const isOutOfStock = stock <= 0;
            const isLowStock = stock > 0 && stock <= lowThreshold;

            if (isOutOfStock && !selectedVariantVisibleWhenOutOfStock) {
              return null;
            }




            return (
              <div
                key={product.id}
                className="overflow-hidden rounded-3xl bg-white shadow-sm"
              >
                {/* Product Image */}
                <div className="aspect-square bg-gray-100">
                  <img
                    src={displayImage}
                    alt={displayImage}
                    className="cursor-pointer transition duration-200 hover:scale-[1.03] active:scale-[0.98]"
                    onClick={() =>
                      setSelectedKit({
                        ...product,
                        image: activeVariant?.image || displayImage,
                        product_code: activeVariant?.product_code || displayCode,
                        prices: {
                          zone1: displayPrice,
                          zone2: displayPrice,
                        },
                        name: activeVariant
                          ? `${product.name} ${activeVariant.label}`
                          : product.name,
                        theme: activeVariant?.theme || product.theme,
                        description: activeVariant?.description || product.description,
                        kitItems: activeVariant?.kitItems || product.kitItems,
                      })
                    }
                  />
                </div>



                {/* Product Info */}
                <div className="p-4">
                  <div className="mb-3">
                    {/* Name + Price */}
                    <div className="flex min-h-[40px] items-start justify-between gap-2">
                      <h3 className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-5 text-gray-800">
                        {product.name}
                      </h3>

                      <p className="shrink-0 text-sm font-semibold text-gray-900">
                        ${displayPrice}
                      </p>
                    </div>
                    {/* MG / Spec */}
                    <div className="mt-2 h-8 -ml-1">
                      {product.variants ? (
                        (() => {
                          const selectedLabel =
                            product.variants[selectedVariantIndex]?.label || "";

                          const sizePillWidth =
                            selectedLabel.length >= 5 ? "w-[98px]" : "w-[82px]";

                          return (
                            <select
                              value={selectedVariantIndex}
                              onChange={(e) =>
                                setSelectedVariants((prev) => ({
                                  ...prev,
                                  [product.id]: Number(e.target.value),
                                }))
                              }
                              className={`h-8 ${sizePillWidth} no-ios-zoom-fix rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 shadow-sm outline-none`}
                            >
                              {product.variants.map((variant, index) => (
                                <option key={variant.product_code} value={index}>
                                  {variant.label}
                                </option>
                              ))}
                            </select>
                          );
                        })()
                      ) : (
                        (() => {
                          const productSpec = product.name
                            .replace(product.name.split(" ")[0], "")
                            .trim();

                          const sizePillWidth =
                            productSpec.length >= 5 ? "w-[98px]" : "w-[82px]";

                          return (
                            <div
                              className={`flex h-8 ${sizePillWidth} items-center rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 shadow-sm`}
                            >
                              {productSpec}
                            </div>
                          );
                        })()
                      )}
                    </div>



                    <div className="mt-3 text-sm font-semibold">
                      {isOutOfStock ? (
                        <span className="text-red-600">Out of stock</span>
                      ) : isLowStock ? (
                        <span className="text-orange-500">Stock: {stock}</span>
                      ) : (
                        <span className="text-[#6F655C]">Stock: {stock}</span>
                      )}
                    </div>

                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2">
                    {/* Protocol / COA */}
                    {(product.show_protocol_button || product.show_coa_button) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProtocol({
                            ...product,
                            product_code:
                              activeVariant?.product_code || product.product_code,
                            image: activeVariant?.image || product.image,
                            name: activeVariant
                              ? `${product.name} ${activeVariant.label}`
                              : product.name,
                            protocolImages:
                              activeVariant?.protocolImages ||
                              product.protocolImages,
                            coaList:
                              activeVariant?.coaList ||
                              product.coaList ||
                              [],
                          });

                          setSelectedCoaImageUrl("");

                          setProtocolTab(
                            product.show_protocol_button ? "protocol" : "coa"
                          );
                        }}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D8D1C8] bg-[#EEEAE4] text-[#A79B8E] shadow-sm transition-all hover:bg-[#E6E0D8] active:scale-95"
                        title={
                          product.show_protocol_button ? "Protocol" : "COA"
                        }
                      >
                        <svg
                          className="h-[20px] w-[20px]"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M7 3.75h7.25L18 7.5v12.75H7V3.75Z"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M14.25 3.75V7.5H18"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M9.5 11h6"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                          />
                          <path
                            d="M9.5 14h6"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                          />
                          <path
                            d="M9.5 17h3.75"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    )}

                    {/* Kit */}
                    {product.show_kit_button && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedKit({
                            ...product,
                            image: activeVariant?.image || displayImage,
                            product_code: activeVariant?.product_code || displayCode,
                            prices: {
                              zone1: displayPrice,
                              zone2: displayPrice,
                            },
                            name: activeVariant
                              ? `${product.name} ${activeVariant.label}`
                              : product.name,
                            theme: activeVariant?.theme || product.theme,
                            description:
                              activeVariant?.description || product.description,
                            kitItems:
                              activeVariant?.kitItems || product.kitItems,
                          })
                        }
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D8D1C8] bg-[#EEEAE4] text-[#A79B8E] shadow-sm transition-all hover:bg-[#E6E0D8] active:scale-95"
                        title="Product Information"
                      >
                        <svg
                          className="h-[20px] w-[20px]"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M12 3.75 19 7.75v8.5l-7 4-7-4v-8.5l7-4Z"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M5.35 8 12 11.85 18.65 8"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M12 11.85v8.1"
                            stroke="currentColor"
                            strokeWidth="1.55"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    )}

                    {/* Add to Cart */}
                    <button
                      onClick={() =>
                        addToCart({
                          ...product,
                          id: product.variants
                            ? Number(`${product.id}${selectedVariantIndex}`)
                            : product.id,
                          product_code: displayCode,
                          image: displayImage,
                          price: displayPrice,
                          stock_quantity: stock,
                          cost_per_unit:
                            activeVariant?.cost_per_unit ??
                            product.cost_per_unit ??
                            0,
                          name: product.variants
                            ? `${product.name} ${activeVariant?.label ?? ""}`
                            : product.name,
                        })
                      }
                      disabled={isOutOfStock}
                      className={`flex h-10 flex-1 items-center justify-center gap-3 rounded-full border px-3 text-sm font-bold shadow-sm transition-all active:scale-95 ${isOutOfStock
                        ? "border-gray-300 bg-gray-100 text-gray-400"
                        : "border-[#D8D1C8] bg-[#EEEAE4] text-[#A79B8E] hover:bg-[#E6E0D8]"
                        }`}
                    >
                      <svg
                        className="h-[20px] w-[20px]"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M6 6h15l-2 8H8L6 6Z"
                          stroke="currentColor"
                          strokeWidth="1.55"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M6 6 5 3H2"
                          stroke="currentColor"
                          strokeWidth="1.55"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <circle
                          cx="9"
                          cy="20"
                          r="1.35"
                          fill="currentColor"
                        />
                        <circle
                          cx="18"
                          cy="20"
                          r="1.35"
                          fill="currentColor"
                        />
                      </svg>

                      <span className="text-base leading-none">+</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!productsLoading && filteredProducts.length === 0 && (
          <div className="mt-6 rounded-[24px] border border-[#E6E0D8] bg-white p-6 text-center shadow-sm">
            <p className="text-base font-bold text-[#5F554C]">
              No products found.
            </p>
            <p className="mt-2 text-sm text-[#8F8276]">
              Try a different search or category.
            </p>
          </div>
        )}
      </main>

      {menuOpen && (
        <div className="fixed inset-0 z-50">
          <div
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-black/30"
          />

          className={`absolute right-0 top-0 h-full w-[85%] max-w-md bg-white transition-transform duration-300 ease-out ${cartOpen ? "translate-x-0" : "translate-x-full"
            }`}
          <div className="shrink-0 px-5 pb-4 pt-5">
            <div className="flex items-center justify-between border-b border-gray-200 pb-4">
              <h2 className="text-xl font-bold">Menu</h2>
              <button
                onClick={() => setMenuOpen(false)}
                className="text-2xl text-gray-500"
              >
                ×
              </button>
            </div>
          </div>

          <div className="py-4 space-y-3">
            <button
              onClick={() => setMenuOpen(false)}
              className="w-full text-left rounded-xl border p-4 font-semibold"
            >
              Products
            </button>

            <button
              onClick={() => {
                alert("Protocols section coming soon.");
                setMenuOpen(false);
              }}
              className="w-full text-left rounded-xl border p-4 font-semibold"
            >
              Protocols
            </button>

            <button
              onClick={() => {
                window.location.href = "/order-lookup";
              }}
              className="w-full text-left rounded-xl border p-4 font-semibold"
            >
              Order Lookup
            </button>




            <button
              onClick={() => {
                alert("Seller Admin coming next.");
                setMenuOpen(false);
              }}
              className="w-full text-left rounded-xl border p-4 font-semibold"
            >
              Admin
            </button>
          </div>
        </div>

      )}

      {recentOrdersOpen && (
        <div className="fixed inset-0 z-50">
          <div
            onClick={() => setRecentOrdersOpen(false)}
            className="absolute inset-0 bg-black/30"
          />

          <div className="absolute right-0 top-0 h-full w-[90%] max-w-sm bg-white shadow-xl p-5 flex flex-col">
            <div className="flex items-center justify-between border-b pb-4">
              <h2 className="text-xl font-bold">Recent Orders</h2>
              <button
                onClick={() => setRecentOrdersOpen(false)}
                className="text-2xl text-gray-500"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 overscroll-contain">
              {recentOrders.length === 0 ? (
                <p className="text-sm text-gray-500">
                  No recent orders saved on this device yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {recentOrders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-2xl border bg-gray-50 p-4"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <p className="font-bold">#{order.orderNumber}</p>
                        <p className="text-sm font-semibold">
                          ${order.total.toFixed(2)}
                        </p>
                      </div>

                      <p className="text-xs text-gray-500">
                        Seller: {order.seller}
                      </p>
                      <p className="text-xs text-gray-500">
                        Payment: {order.paymentMethod}
                      </p>
                      <p className="text-xs text-gray-500 mb-3">
                        {new Date(order.createdAt).toLocaleString()}
                      </p>

                      <div className="space-y-1">
                        {order.items.map((item) => (
                          <p key={item.id} className="text-sm">
                            {item.quantity}x {item.name}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => setRecentOrdersOpen(false)}
              className="w-full rounded-full bg-black py-3 font-semibold text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}


      <div
        className={`fixed inset-0 z-50 transition ${cartOpen ? "pointer-events-auto" : "pointer-events-none"
          }`}
      >
        <div
          className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${cartOpen ? "opacity-100" : "opacity-0"
            }`}
          onClick={() => setCartOpen(false)}
        />

        <div
          className={`absolute right-0 top-0 flex h-[100dvh] w-[90%] max-w-md flex-col overflow-hidden bg-white shadow-xl transition-transform duration-300 ease-out ${cartOpen ? "translate-x-0" : "translate-x-full"
            }`}
        >
          {/* Drawer Header */}
          <div className="shrink-0 px-5 pb-4 pt-5">
            <div className="flex items-center justify-between border-b border-[#E6E0D8] pb-4">
              <h2 className="text-2xl font-bold tracking-tight text-[#1F1A17]">
                {checkoutOpen ? "Checkout" : "Your Cart"}
              </h2>

              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-2xl leading-none text-[#7F756B] transition-all hover:bg-[#F6F3EF] active:scale-95"
                aria-label="Close cart"
              >
                ×
              </button>
            </div>
          </div>

          {!checkoutOpen ? (
            <>
              {/* Cart Items */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
                {cart.length === 0 ? (
                  <div className="rounded-[24px] border border-[#E6E0D8] bg-[#FBFAF8] p-5 text-center">
                    <p className="text-sm font-semibold text-[#6F655C]">
                      Your cart is empty.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-[22px] border border-[#E6E0D8] bg-white p-3 shadow-sm"
                      >
                        <div className="flex gap-3">
                          <img
                            src={item.image}
                            className="h-16 w-16 shrink-0 rounded-xl border border-[#E6E0D8] bg-[#F8F5F1] object-contain"
                            alt={item.name}
                          />

                          <div className="min-w-0 flex-1">
                            <h3 className="line-clamp-2 text-sm font-bold leading-5 text-[#1F1A17]">
                              {item.name}
                            </h3>

                            <p className="mt-1 text-sm font-semibold text-[#6F655C]">
                              ${item.price}
                            </p>

                            <div className="mt-3 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => changeQuantity(item.id, -1)}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D8D1C8] bg-white text-lg font-bold text-[#5F554C] shadow-sm transition-all active:scale-95"
                              >
                                -
                              </button>

                              <span className="min-w-5 text-center text-sm font-bold text-[#5F554C]">
                                {item.quantity}
                              </span>

                              <button
                                type="button"
                                onClick={() => changeQuantity(item.id, 1)}
                                disabled={
                                  item.quantity >=
                                  Number(item.stock_quantity ?? 0)
                                }
                                className={`flex h-8 w-8 items-center justify-center rounded-full border border-[#D8D1C8] bg-white text-lg font-bold text-[#5F554C] shadow-sm transition-all active:scale-95 ${item.quantity >=
                                  Number(item.stock_quantity ?? 0)
                                  ? "cursor-not-allowed opacity-40"
                                  : ""
                                  }`}
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            className="self-start rounded-full px-2 py-1 text-xs font-bold text-red-500 transition hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Cart Footer */}
              <div className="shrink-0 border-t border-[#E6E0D8] bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4 shadow-[0_-8px_20px_rgba(0,0,0,0.04)]">
                <div className="mb-4 flex items-center justify-between text-lg font-bold text-[#1F1A17]">
                  <span>Total</span>
                  <span>${cartTotal.toFixed(2)}</span>
                </div>

                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={() => setCheckoutOpen(true)}
                  className="w-full rounded-full bg-[#A79B8E] py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 disabled:opacity-50"
                >
                  Checkout
                </button>
              </div>
            </>
          ) : (
            /* Checkout Content */
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none] px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2">
              <div className="space-y-4">
                <div className="rounded-[24px] border border-[#E6E0D8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3" /><path d="M5 19v-1a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1" /></svg>
                    <span>Customer Details</span>
                  </p>

                  <div className="space-y-3">
                    <input
                      className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                      placeholder="Full Name"
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({ ...form, fullName: e.target.value })
                      }
                    />

                    <div
                      className="relative"
                      onBlur={(e) => {
                        const nextFocus = e.relatedTarget as Node | null;

                        if (!nextFocus || !e.currentTarget.contains(nextFocus)) {
                          setTimeout(() => {
                            setAddressSuggestionsOpen(false);
                          }, 150);
                        }
                      }}
                    >
                      <input
                        className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                        placeholder="Address Line 1"
                        value={form.address1}
                        onFocus={() => {
                          if (addressSuggestions.length > 0) {
                            setAddressSuggestionsOpen(true);
                          }
                        }}
                        onChange={(e) => searchAddressSuggestions(e.target.value)}
                      />

                      {addressSuggestionsOpen && (
                        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-[#E6E0D8] bg-white shadow-lg">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setAddressSuggestions([]);
                              setAddressSuggestionsOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-3 border-b border-[#E6E0D8] bg-[#F8F5F1] px-4 py-3 text-left transition hover:bg-[#EFE8E1]"
                          >
                            <span>
                              <span className="block text-sm font-bold leading-5 text-[#A79B8E]">
                                Use the address I typed
                              </span>

                              <span className="mt-0.5 block text-xs font-semibold leading-5 text-[#7F756B]">
                                Close suggestions and continue manually
                              </span>
                            </span>

                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#D8D1C8] bg-white text-sm font-bold text-[#A79B8E]">
                              ×
                            </span>
                          </button>

                          {addressLoading ? (
                            <p role="status" className="px-4 py-3 text-sm text-[#6F655C]">Searching addresses…</p>
                          ) : addressSuggestions.length > 0 ? (
                            addressSuggestions.map((suggestion) => (
                              <button
                                key={suggestion.properties.place_id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => selectAddressSuggestion(suggestion)}
                                className="w-full border-b border-[#F0ECE6] px-4 py-3 text-left text-sm leading-5 text-[#5F554C] last:border-b-0 hover:bg-[#F8F5F1]"
                              >
                                {suggestion.properties.formatted}
                              </button>
                            ))
                          ) : (
                            <div className="px-4 py-3 text-sm leading-5 text-[#6F655C]">
                              No exact match found. You can continue using the typed address.
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <input
                      className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                      placeholder="Apartment, Suite, Unit, Floor, etc. optional"
                      value={form.address2}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          address2: e.target.value,
                        })
                      }
                    />

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <input
                        className="col-span-2 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20 sm:col-span-1"
                        placeholder="City"
                        value={form.city}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            city: e.target.value,
                          })
                        }
                      />

                      <input
                        className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                        placeholder="State"
                        maxLength={2}
                        value={form.state}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            state: e.target.value.toUpperCase(),
                          })
                        }
                      />

                      <input
                        className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                        placeholder="ZIP"
                        inputMode="numeric"
                        value={form.zip}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            zip: e.target.value,
                          })
                        }
                      />
                    </div>

                    <input
                      className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                      placeholder="Email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                    />
                    <p className="mt-2 px-1 text-xs leading-5 text-[#8F8276]">
                      Order updates come from <span className="font-semibold text-[#5F554C]">support@aeelixir.com</span>. If missing, check Spam or Junk.
                    </p>

                    <input
                      className="w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none sm:text-sm transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
                      placeholder="Phone"
                      value={form.phone}
                      onChange={(e) =>
                        setForm({ ...form, phone: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setShippingUnlockClicks((current) => {
                        const next = current + 1;

                        if (next >= 5) {
                          setShowShippingCodeModal(true);
                          return 0;
                        }

                        return next;
                      });
                    }}
                    className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M4 7h10v9H4V7Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M14 10h3.5L20 13v3h-6v-6Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="7"
                        cy="18"
                        r="1.5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <circle
                        cx="17"
                        cy="18"
                        r="1.5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                    </svg>

                    <span>Shipping Method</span>
                  </button>

                  {shippingStatus === "loading" ? (
                    <p role="status" className="text-sm text-[#6F655C]">Loading shipping options…</p>
                  ) : shippingStatus === "error" ? (
                    <div className="rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-4 text-sm text-[#6F655C]">
                      <p role="alert">We couldn’t load shipping options. Please try again.</p>
                      <button type="button" className="mt-3 rounded-full border border-[#D8D1C8] px-4 py-2 font-bold"
                        onClick={() => {
                          setShippingStatus("loading");
                          setShippingRetry((attempt) => attempt + 1);
                        }}>
                        Retry shipping
                      </button>
                    </div>
                  ) : visibleShippingMethods.length === 0 ? (
                    <p role="status" className="text-sm text-[#6F655C]">No shipping options are currently available.</p>
                  ) : (
                    <div className="space-y-3">
                      {visibleShippingMethods.map((method) => {
                        const isSelected = selectedShippingMethodId === method.id;

                        return (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => setSelectedShippingMethodId(method.id)}
                            className={`w-full rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${isSelected
                              ? "border-[#A79B8E] bg-[#F8F5F1] shadow-sm"
                              : "border-[#E6E0D8] bg-white hover:bg-[#FBFAF8]"
                              }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <div
                                  className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-full border ${isSelected
                                    ? "border-[#A79B8E] bg-[#A79B8E]"
                                    : "border-[#D8D1C8] bg-white"
                                    }`}
                                >
                                  {isSelected && (
                                    <div className="h-2 w-2 rounded-full bg-white" />
                                  )}
                                </div>

                                <div>
                                  <p className="font-bold text-[#5F554C]">
                                    {method.display_label}
                                  </p>

                                  {method.description && (
                                    <p className="mt-1 text-sm leading-5 text-[#6F655C]">
                                      {method.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <p className="shrink-0 font-bold text-[#5F554C]">
                                ${Number(method.price || 0).toFixed(2)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-4 shadow-sm">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-14 5h3" /></svg>
                    <span>Payment Method</span>
                  </p>

                  <select
                    className={`w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-bold outline-none sm:text-sm transition focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20 ${form.paymentMethod
                      ? "text-[#5F554C]"
                      : "text-[#B6ADA4]"
                      }`}
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm({ ...form, paymentMethod: e.target.value })
                    }
                  >
                    <option value="" disabled>
                      Select Payment
                    </option>
                    {paymentMethods.map((method) => (
                      <option key={method.id} value={method.name}>
                        {method.display_label}
                      </option>
                    ))}
                  </select>

                  {selectedPaymentMethod && (
                    <div className="mt-4 rounded-2xl border border-[#D8D1C8] bg-[#F8F5F1] p-4 text-sm text-[#6F655C] shadow-sm">
                      <div className="mb-3 flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#A79B8E] shadow-sm">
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
                              strokeWidth="1.7"
                            />
                            <path
                              d="M3 9h18"
                              stroke="currentColor"
                              strokeWidth="1.7"
                            />
                            <path
                              d="M7 15h4"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                            />
                          </svg>
                        </div>

                        <p className="font-bold text-[#5F554C]">
                          {selectedPaymentMethod.display_label} Payment
                        </p>
                      </div>

                      {selectedPaymentMethod.account_value && (
                        <div className="mb-3 rounded-xl border border-[#E6E0D8] bg-white px-3 py-2 text-center">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#9A9188]">
                            Payment Info
                          </p>
                          <p className="mt-1 font-bold text-[#5F554C]">
                            {selectedPaymentMethod.account_value}
                          </p>
                        </div>
                      )}

                      <p className="leading-6 text-[#6F655C]">
                        {selectedPaymentMethod.instructions ||
                          "Complete your payment using the selected method and include your order number."}
                      </p>
                    </div>
                  )}
                </div>

                {promotion.enabled && (
                  <div className="rounded-[24px] border border-[#E6E0D8] bg-white p-4">
                    <label htmlFor="promotion-code" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z" /><circle cx="8" cy="8" r="1" /></svg>
                      <span>Promotion Code</span>
                    </label>
                    <div className="flex gap-2">
                      <input id="promotion-code" autoComplete="off" maxLength={32}
                        value={promotion.codeInput}
                        onChange={(event) => promotion.setCodeInput(event.target.value.toUpperCase())}
                        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); promotion.apply(); } }}
                        placeholder="Enter code"
                        aria-describedby="promotion-status"
                        className="min-w-0 flex-1 rounded-xl border border-[#D8D1C8] px-3 py-2 text-base text-[#5F554C] outline-none sm:text-sm focus:border-[#A79B8E]" />
                      <button type="button" onClick={promotion.apply} disabled={!promotion.codeInput.trim() || promotion.checking}
                        className="rounded-full bg-[#A79B8E] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Apply</button>
                    </div>
                    <div id="promotion-status" aria-live="polite" className="mt-2 text-xs leading-5">
                      {promotion.checking ? <p className="text-[#6F655C]">Verifying order total…</p>
                        : promotion.error ? <p className="text-red-700">{promotion.error}</p>
                        : freeShipping && shippingDiscountAmount <= 0 ? <p className="text-[#6F655C]">{freeShippingMessage}</p>
                        : promotion.quote?.code ? <p className="text-green-700">{promotion.quote.code} applied.</p>
                        : <p className="text-[#6F655C]">Enter a promo code to see eligible savings.</p>}
                    </div>
                    {promotion.appliedCode && <button type="button" onClick={promotion.remove} className="mt-2 text-xs font-semibold text-[#6F655C] underline">Remove code</button>}
                    {promotion.error && <button type="button" onClick={promotion.refresh} className="ml-3 mt-2 text-xs font-semibold text-[#6F655C] underline">Try again</button>}
                  </div>
                )}

                <div className="rounded-[24px] border border-[#E6E0D8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Order Total
                  </p>

                  <div className="space-y-2 text-sm text-[#6F655C]">
                    <div className="flex items-center justify-between">
                      <span>Subtotal</span>
                      <span className="font-bold text-[#5F554C]">
                        ${checkoutSubtotal.toFixed(2)}
                      </span>
                    </div>

                    {discountAmount > 0 && <div className="flex items-center justify-between gap-3 text-green-700">
                      <span>Discount · {promotion.quote?.code}</span><span className="font-bold">−${discountAmount.toFixed(2)}</span>
                    </div>}
                    {shippingDiscountAmount > 0 && <div className="flex items-center justify-between gap-3 text-green-700">
                      <span>Free shipping · {promotion.quote?.code}</span><span className="font-bold">−${shippingDiscountAmount.toFixed(2)}</span>
                    </div>}
                    <div className="flex items-center justify-between">
                      <span>
                        Shipping
                        {selectedShippingMethod
                          ? ` · ${selectedShippingMethod.display_label}`
                          : ""}
                      </span>
                      <span className="font-bold text-[#5F554C]">
                        ${shippingPrice.toFixed(2)}
                      </span>
                    </div>

                    <div className="border-t border-[#E6E0D8] pt-2">
                      <div className="flex items-center justify-between text-base font-bold text-[#1F1A17]">
                        <span>Total</span>
                        <span>${cartTotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                  {referredBy && (
                    <div className="mt-3 flex justify-center">
                      <span className="max-w-full break-words rounded-full border border-[#DED2C4] bg-[#EEE5DA] px-3 py-1.5 text-center text-xs font-semibold leading-4 text-[#514438]">
                        Referred by: {referredBy}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={openOrderReviewModal}
                  disabled={isSubmitting || !promotion.ready || shippingStatus !== "ready" || visibleShippingMethods.length === 0}
                  className="w-full rounded-full bg-[#A79B8E] py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 disabled:opacity-50"
                >
                  {promotion.checking ? "Verifying Total…" : "Review Order"}
                </button>

                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="w-full rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F3F0EC] active:scale-95"
                >
                  Back to Cart
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showShippingCodeModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 px-5 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-[28px] border border-[#E6E0D8] bg-white p-6 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
              Staff Shipping Unlock
            </p>

            <h2 className="mt-2 text-2xl font-bold text-[#5F554C]">
              Enter staff code
            </h2>

            <p className="mt-2 text-sm leading-6 text-[#6F655C]">
              This unlocks the staff-only Local Delivery / Pickup shipping
              option for this checkout session.
            </p>

            <input
              type="password"
              value={shippingUnlockCode}
              onChange={(e) => setShippingUnlockCode(e.target.value)}
              placeholder="Enter code"
              className="mt-5 w-full rounded-2xl border border-[#D8D1C8] bg-white px-4 py-3 text-base font-semibold text-[#5F554C] outline-none transition placeholder:text-[#B6ADA4] focus:border-[#A79B8E] focus:ring-2 focus:ring-[#A79B8E]/20"
            />

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowShippingCodeModal(false);
                  setShippingUnlockCode("");
                }}
                className="rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F3F0EC] active:scale-95"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => {
                  if (
                    shippingUnlockCode.trim().toUpperCase() !==
                    STAFF_SHIPPING_UNLOCK_CODE
                  ) {
                    alert("Invalid staff code.");
                    return;
                  }

                  const staffMethod = shippingMethods.find((method) => {
                    const methodName = method.name.toLowerCase();

                    return (
                      STAFF_ONLY_SHIPPING_NAMES.includes(methodName) ||
                      methodName.includes("pickup") ||
                      methodName.includes("local")
                    );
                  });

                  setStaffShippingUnlocked(true);

                  if (staffMethod) {
                    setSelectedShippingMethodId(staffMethod.id);
                  }

                  setShowShippingCodeModal(false);
                  setShippingUnlockCode("");
                }}
                className="rounded-full bg-[#A79B8E] py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
              >
                Unlock
              </button>
            </div>
          </div>
        </div>
      )}



      {showOrderReviewModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 px-4 py-5 backdrop-blur-[2px]">
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-[28px] border border-[#E6E0D8] bg-white shadow-2xl">
            <div className="shrink-0 border-b border-[#E6E0D8] px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Review Order
                  </p>

                  <h2 className="mt-1 text-2xl font-bold leading-tight text-[#5F554C]">
                    Confirm Your Information
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setShowOrderReviewModal(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-[#7F756B] transition-all hover:bg-[#F6F3EF] active:scale-95"
                  aria-label="Close review order"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="space-y-3">
                <div className="rounded-[24px] border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Customer
                  </p>

                  <div className="space-y-1.5 text-[15px] leading-6 text-[#6F655C]">
                    <p>
                      <span className="font-bold text-[#5F554C]">Name:</span>{" "}
                      {form.fullName}
                    </p>

                    <p className="break-words">
                      <span className="font-bold text-[#5F554C]">Email:</span>{" "}
                      {form.email}
                    </p>

                    <p>
                      <span className="font-bold text-[#5F554C]">Phone:</span>{" "}
                      {form.phone}
                    </p>
                  </div>
                </div>

                <div className="rounded-[24px] border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                      Shipping Address
                    </p>

                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#A35A2C]">
                      Verify
                    </p>
                  </div>

                  <div className="rounded-[20px] border border-[#E6E0D8] bg-white px-4 py-3 text-[15px] font-semibold leading-7 text-[#5F554C]">
                    {buildCustomerAddress()}
                  </div>

                  <p className="mt-2 text-xs font-semibold leading-5 text-[#A35A2C]">
                    Incorrect address? Tap “Back to Edit” before placing the order.
                  </p>
                </div>

                <div className="rounded-[24px] border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Order Details
                  </p>

                  <div className="divide-y divide-[#E6E0D8] overflow-hidden rounded-[20px] border border-[#E6E0D8] bg-white">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-bold leading-5 text-[#5F554C]">
                            {item.quantity}x {item.name}
                          </p>

                          <p className="mt-1 text-xs font-semibold text-[#8F8276]">
                            ${item.price.toFixed(2)} each
                          </p>
                        </div>

                        <p className="shrink-0 font-bold text-[#5F554C]">
                          ${(item.price * item.quantity).toFixed(2)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[24px] border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Payment & Total
                  </p>

                  <div className="space-y-2 text-[15px] text-[#6F655C]">
                    <div className="flex items-start justify-between gap-3">
                      <span>Payment</span>
                      <span className="text-right font-bold text-[#5F554C]">
                        {selectedPaymentMethod?.display_label || form.paymentMethod}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <span>Shipping</span>
                      <span className="text-right font-bold text-[#5F554C]">
                        {selectedShippingMethod?.display_label || "Not selected"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span>Subtotal</span>
                      <span className="font-bold text-[#5F554C]">
                        ${checkoutSubtotal.toFixed(2)}
                      </span>
                    </div>

                    {discountAmount > 0 && <div className="flex items-center justify-between gap-3 text-green-700">
                      <span>Discount · {promotion.quote?.code}</span><span className="font-bold">−${discountAmount.toFixed(2)}</span>
                    </div>}
                    {shippingDiscountAmount > 0 && <div className="flex items-center justify-between gap-3 text-green-700">
                      <span>Free shipping · {promotion.quote?.code}</span><span className="font-bold">−${shippingDiscountAmount.toFixed(2)}</span>
                    </div>}
                    <div className="flex items-center justify-between">
                      <span>Shipping Fee</span>
                      <span className="font-bold text-[#5F554C]">
                        ${shippingPrice.toFixed(2)}
                      </span>
                    </div>

                    <div className="border-t border-[#E6E0D8] pt-2">
                      <div className="flex items-center justify-between text-base font-bold text-[#1F1A17]">
                        <span>Total</span>
                        <span>${cartTotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 shrink-0 border-t border-[#E6E0D8] bg-white p-4 shadow-[0_-8px_20px_rgba(0,0,0,0.04)]">
              {promotion.enabled && !promotion.ready && <p role="status" className="mb-3 text-sm text-red-700">
                {promotion.error || "Verifying your order total…"} {promotion.error && "Return to edit to update or remove the code."}
              </p>}
              <CheckoutAcknowledgment accepted={checkoutAcknowledged} onAccept={() => setCheckoutAcknowledged(true)} />
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowOrderReviewModal(false)}
                  disabled={isSubmitting}
                  className="rounded-full border border-[#D8D1C8] bg-white px-3 py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F3F0EC] active:scale-95 disabled:opacity-50"
                >
                  Back to Edit
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowOrderReviewModal(false);
                    handleOrderSubmit();
                  }}
                  disabled={isSubmitting || !promotion.ready || !checkoutAcknowledged}
                  className="rounded-full bg-[#A79B8E] px-3 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : form.paymentMethod === "paypal_sandbox" ? "Continue to payment" : "Submit order"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {orderNotice && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 px-5 py-4 backdrop-blur-[2px]">
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-[28px] border border-[#E6E0D8] bg-white p-6 text-center shadow-2xl">
            <h2 className="mb-3 text-2xl font-bold text-[#5F554C]">
              Order Received
            </h2>

            {orderNumber && (
              <div className="mb-5 rounded-2xl border border-[#E6E0D8] bg-[#F6F3EF] p-4">
                <p className="text-xs font-medium tracking-wide text-[#7F756B]">
                  Order Number
                </p>
                <p className="text-lg font-bold tracking-wide text-[#5F554C]">
                  #{orderNumber}
                </p>
                {submittedDiscount && (
                  <div className="mt-2 text-sm font-bold">
                    <p className="text-green-700">{submittedDiscount.label} ({submittedDiscount.code}) · −${submittedDiscount.amount.toFixed(2)}</p>
                    <p>Order total · ${submittedDiscount.total.toFixed(2)}</p>
                  </div>
                )}
              </div>
            )}

            <p className="mb-5 text-sm leading-6 text-[#6F655C]">
              {orderNotice}
            </p>

            {paypalSandboxOrder && (
              <div className="mb-5 rounded-2xl border border-[#E6E0D8] bg-[#FBFAF8] p-4 text-left">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#5F554C]">PayPal sandbox checkout</p>
                    <p className="mt-1 text-sm text-[#6F655C]">Test total: <strong>${paypalSandboxOrder.total.toFixed(2)} USD</strong></p>
                  </div>
                  <span className="rounded-full bg-[#FFF3D8] px-3 py-1 text-xs font-bold text-[#805B12]">TEST MODE</span>
                </div>
                <PayPalSandboxButtons orderId={paypalSandboxOrder.id} onPaid={() => {
                  setPaypalSandboxOrder(null);
                  setOrderNotice("PayPal sandbox payment was captured and this test order is marked paid. No live funds were moved.");
                }} />
                <button type="button" className="mt-3 w-full text-sm font-semibold text-[#8F8276] underline" onClick={() => { setPaypalSandboxOrder(null); setOrderNotice("The test order remains pending. You can close this window; no payment was captured."); }}>Close without paying</button>
              </div>
            )}

            {showEmailReminder && (
              <div className="mb-5 rounded-2xl border border-[#E6BCB7] bg-[#FFF5F3] px-4 py-4 text-left shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E6BCB7] bg-[#FBE5E2] text-[#A5524D]">
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
                      <path d="m4.5 7 7.5 6 7.5-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-[#9C4742]">Important: Check Your Email</h3>
                    <p className="mt-2 text-sm leading-5 text-[#765A56]">
                      If you don&apos;t see our message in your inbox, check your <span className="font-bold text-[#A5524D]">Spam or Junk</span> folder and mark it as <span className="font-bold text-[#A5524D]">Not Spam</span> to help future emails reach your inbox.
                    </p>
                    <p className="mt-2 break-all text-xs text-[#9B7772]">Sent from support@aeelixir.com</p>
                  </div>
                </div>
              </div>
            )}

            {submittedPaymentMethod && (
              <div className="mb-5 rounded-2xl border border-[#D8D1C8] bg-[#FBFAF8] p-5 text-sm text-[#6F655C] shadow-sm">
                <p className="mb-3 font-bold text-[#5F554C]">
                  {submittedPaymentMethod.display_label} Payment
                </p>

                {submittedPaymentMethod.account_value && (
                  <div className="mb-3 rounded-xl border border-[#E6E0D8] bg-white px-3 py-2 text-center">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#9A9188]">
                      Payment Info
                    </p>
                    <p className="mt-1 font-bold text-[#5F554C]">
                      {submittedPaymentMethod.account_value}
                    </p>
                  </div>
                )}

                <p className="leading-6">
                  {submittedPaymentMethod.instructions ||
                    "Complete your payment using the selected method."}
                </p>

                <p className="mt-3 leading-6">
                  Include your order number:
                </p>

                <p className="mt-1 font-bold tracking-wide text-[#5F554C]">
                  #{orderNumber}
                </p>
              </div>
            )}

            {whatsAppUrl && (
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 block w-full rounded-full bg-[#A79B8E] py-3 text-center text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
              >
                Send Order via WhatsApp
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setOrderNotice("");
                setShowEmailReminder(false);
                setOrderNumber("");
                setSubmittedDiscount(null);
                setWhatsAppUrl("");
                setSubmittedPaymentMethod(null);
              }}
              className="w-full rounded-full border border-[#D8D1C8] bg-white py-3 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F3F0EC] active:scale-95"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {selectedKit && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 px-4 py-5 backdrop-blur-[2px]">
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-[28px] border border-[#E6E0D8] bg-white shadow-2xl sm:max-w-xl lg:max-w-2xl">            <div className="flex shrink-0 items-start justify-between border-b border-[#E6E0D8] p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                Product Information
              </p>

              <h2 className="mt-1 text-xl font-bold tracking-wide text-[#5F554C]">
                {selectedKit.name}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setSelectedKit(null)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-xl leading-none text-[#7F756B] transition-all hover:bg-[#F6F3EF] active:scale-95"
              aria-label="Close product information"
            >
              ×
            </button>
          </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              <div className="mb-5 flex justify-center">
                <div className="rounded-3xl border border-[#E6E0D8] bg-[#F6F3EF] p-3 shadow-sm">
                  <img
                    src={selectedKit.image}
                    alt={selectedKit.name}
                    className="h-36 w-36 rounded-2xl object-contain"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    Product Description
                  </p>

                  <p className="text-sm leading-6 text-[#6F655C]">
                    {selectedKit.description || "Product information will be updated soon."}
                  </p>
                </div>

                {isBacWaterInfo && (
                  <div className="rounded-3xl border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                      Average BAC Water Usage
                    </p>

                    <div className="space-y-3">
                      {bacWaterUsageItems.map((item) => (
                        <div
                          key={item.size}
                          className="rounded-2xl border border-[#E6E0D8] bg-white p-3"
                        >
                          <p className="text-sm font-bold text-[#5F554C]">
                            {item.size}
                          </p>
                          <p className="mt-1 text-sm leading-5 text-[#6F655C]">
                            {item.usage}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-3xl border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                    What’s Included
                  </p>

                  <div className="space-y-2 text-sm text-[#6F655C]">
                    {whatsIncludedItems.map((item, index) => (
                      <div key={index} className="flex gap-2 leading-6">
                        <span className="min-w-5 font-bold text-[#A79B8E]">
                          {index + 1}.
                        </span>
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {showRequiredNotIncluded && (
                  <div className="rounded-3xl border border-[#D8D1C8] bg-[#FBFAF8] p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2">
                      <svg
                        className="h-4 w-4 shrink-0 text-[#A35A2C]"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 4 21 20H3L12 4Z"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M12 9v5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                        <circle cx="12" cy="17" r="1" fill="currentColor" />
                      </svg>

                      <p className="text-xs font-bold uppercase tracking-wide text-[#A35A2C]">
                        Required But Not Included
                      </p>
                    </div>

                    <div className="space-y-2 text-sm leading-6 text-[#6F655C]">
                      <div className="flex gap-2">
                        <span className="min-w-5 font-bold text-[#A35A2C]">1.</span>
                        <span>1x BAC Water</span>
                      </div>

                      <div className="flex gap-2">
                        <span className="min-w-5 font-bold text-[#A35A2C]">2.</span>
                        <div>
                          <p>Minimum of 10 Syringes</p>
                          <p className="mt-1 text-sm leading-6 text-[#6F655C]">
                            One syringe is used to reconstitute the vial. It is not for dosing.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="my-4 border-t border-[#E6E0D8]" />

                    <div className="flex gap-2 text-sm leading-6 text-[#6F655C]">
                      <svg
                        className="mt-1 h-4 w-4 shrink-0 text-[#A35A2C]"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="12"
                          cy="12"
                          r="9"
                          stroke="currentColor"
                          strokeWidth="1.8"
                        />
                        <path
                          d="M12 11v5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                        <circle cx="12" cy="8" r="1" fill="currentColor" />
                      </svg>

                      <p>
                        Please review the protocol before use. Items listed above may be needed
                        separately for proper reconstitution.
                      </p>
                    </div>
                  </div>
                )}

              </div>
            </div>

            <div className="shrink-0 border-t border-[#E6E0D8] bg-white p-5">
              <button
                type="button"
                onClick={() => setSelectedKit(null)}
                className="w-full rounded-full bg-[#A79B8E] py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#978D82] active:scale-95"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}


      {selectedProtocol && (
        <div className="fixed inset-0 z-[70] bg-white">
          {/* Protocol Header */}
          <div className="sticky top-0 z-10 border-b border-[#978D82] bg-[#A79B8E]">
            <div className="flex items-center justify-between px-5 py-3">
              <img
                src={logoUrl}
                alt={siteName}
                className="h-10 w-auto object-contain"
              />

              <button
                type="button"
                onClick={() => {
                  setSelectedProtocol(null);
                  setSelectedCoaImageUrl("");
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full text-3xl font-light leading-none text-white transition-all hover:bg-white/10 active:scale-95"
                aria-label="Close protocol"
              >
                ×
              </button>
            </div>
          </div>

          {/* Protocol Body */}
          <div className="h-[calc(100vh-65px)] overflow-y-auto bg-[#F7F5F2] px-4 py-5 sm:px-6 sm:py-7">
            <div className="mx-auto w-full max-w-md overflow-hidden rounded-[28px] border border-[#E6E0D8] bg-white p-4 shadow-xl sm:max-w-3xl sm:p-6">
              {/* Protocol Title */}
              <div className="mb-5 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-[#A79B8E]">
                  Protocol Details
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-wide text-[#5F554C] sm:text-2xl">
                  {selectedProtocol.name} Protocol
                </h2>
              </div>

              {/* Tabs */}
              {selectedProtocol.show_protocol_button && (
                <div className="mb-5 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setProtocolTab("protocol");
                      setSelectedCoaImageUrl("");
                    }}
                    className={`rounded-full px-5 py-2 text-sm font-bold shadow-sm transition-all active:scale-95 ${protocolTab === "protocol"
                      ? "bg-[#A79B8E] text-white"
                      : "border border-[#D8D1C8] bg-[#EEEAE4] text-[#A79B8E] hover:bg-[#E6E0D8]"
                      }`}
                  >
                    Protocol
                  </button>

                  {selectedProtocol.show_coa_button && (
                    <button
                      type="button"
                      onClick={() => {
                        setProtocolTab("coa");
                        setSelectedCoaImageUrl("");
                      }}
                      className={`rounded-full px-5 py-2 text-sm font-bold shadow-sm transition-all active:scale-95 ${protocolTab === "coa"
                        ? "bg-[#A79B8E] text-white"
                        : "border border-[#D8D1C8] bg-[#EEEAE4] text-[#A79B8E] hover:bg-[#E6E0D8]"
                        }`}
                    >
                      COA
                    </button>
                  )}
                </div>
              )}

              {/* Image */}
              {protocolTab === "protocol" && (
                <div className="overflow-hidden rounded-[24px] border border-[#E6E0D8] bg-[#FBFAF8] p-2 shadow-sm sm:p-4">
                  {selectedProtocol.protocolImages.protocol ? (
                    <img
                      src={selectedProtocol.protocolImages.protocol}
                      alt={`${selectedProtocol.name} protocol`}
                      className="mx-auto w-full rounded-[18px] object-contain"
                    />
                  ) : (
                    <div className="rounded-[20px] bg-white p-6 text-center text-sm font-semibold text-[#6F655C]">
                      Protocol image has not been added yet.
                    </div>
                  )}
                </div>
              )}

              {protocolTab === "coa" && (
                <div className="rounded-[24px] border border-[#E6E0D8] bg-[#FBFAF8] p-3 shadow-sm sm:p-4">
                  {selectedCoaImageUrl ? (
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedCoaImageUrl("")}
                        className="mb-4 rounded-full border border-[#D8D1C8] bg-white px-4 py-2 text-sm font-bold text-[#A79B8E] shadow-sm transition-all hover:bg-[#F8F5F1] active:scale-95"
                      >
                        ← Back to COA List
                      </button>

                      <div className="overflow-hidden rounded-[20px] border border-[#E6E0D8] bg-white p-2">
                        <img
                          src={selectedCoaImageUrl}
                          alt={`${selectedProtocol.name} COA`}
                          className="mx-auto w-full rounded-[16px] object-contain"
                        />
                      </div>
                    </div>
                  ) : selectedProtocol.coaList && selectedProtocol.coaList.length > 0 ? (
                    <div className="overflow-hidden rounded-[20px] border border-[#E6E0D8] bg-white">
                      <div className="grid grid-cols-[1.4fr_0.8fr_0.7fr] gap-2 border-b border-[#E6E0D8] bg-[#F8F5F1] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#8F8276]">
                        <p>Net Content</p>
                        <p>Date</p>
                        <p className="text-right">Purity</p>
                      </div>

                      <div className="divide-y divide-[#EFEAE4]">
                        {selectedProtocol.coaList.map((coa, index) => (
                          <button
                            key={`${coa.imageUrl}-${index}`}
                            type="button"
                            onClick={() => setSelectedCoaImageUrl(coa.imageUrl)}
                            className="grid w-full grid-cols-[1.4fr_0.8fr_0.7fr] gap-2 px-4 py-4 text-left text-sm transition hover:bg-[#FBFAF8] active:scale-[0.99]"
                          >
                            <div>
                              <p className="font-bold text-[#5F554C]">
                                {coa.name || "Not listed"}
                              </p>
                              <p className="mt-1 text-xs font-semibold text-[#A79B8E]">
                                Tap to view COA
                              </p>
                            </div>

                            <p className="font-semibold text-[#6F655C]">
                              {coa.date || "—"}
                            </p>

                            <p className="text-right font-bold text-green-700">
                              {coa.purity || "—"}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[20px] bg-white p-6 text-center text-sm font-semibold text-[#6F655C]">
                      No COAs have been added for this product yet.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
