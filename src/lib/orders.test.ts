import { describe, expect, it } from "vitest";

import type { Product } from "@/data/products";
import {
  orderNotes,
  orderSchema,
  orderWhatsAppMessage,
  type OrderDetails,
  type OrderLine,
} from "@/lib/orders";

const DELIVERY = {
  receiving: "delivery",
  name: "Test Customer",
  phone: "0300 0000000",
  email: "",
  city: "Gujrat",
  address: "House 1, Street 2",
  notes: "",
} satisfies OrderDetails;

const COLLECT = {
  receiving: "collect",
  name: "Test Customer",
  phone: "0300 0000000",
} satisfies OrderDetails;

describe("orderSchema", () => {
  it("accepts a delivery with an address and no email", () => {
    expect(orderSchema.safeParse(DELIVERY).success).toBe(true);
  });

  it.each(["city", "address"])("refuses a delivery with no %s", (field) => {
    const result = orderSchema.safeParse({ ...DELIVERY, [field]: "" });
    expect(result.error?.issues.map((i) => i.path[0])).toEqual([field]);
  });

  it("does not ask a customer collecting from the shop for an address", () => {
    expect(orderSchema.safeParse({ ...COLLECT, city: "", address: "" }).success).toBe(true);
  });

  it("refuses an email that is not one", () => {
    expect(orderSchema.safeParse({ ...COLLECT, email: "nobody" }).success).toBe(false);
  });
});

describe("orderNotes", () => {
  it("carries the address and email the orders table has no column for", () => {
    expect(orderNotes({ ...DELIVERY, email: "a@example.com", notes: "Ring size 14" })).toBe(
      "Home delivery\nAddress: House 1, Street 2, Gujrat\nEmail: a@example.com\n\nRing size 14",
    );
  });

  // orders_field_limits refuses the whole order past 1000.
  it("fits the notes column with every field at its limit", () => {
    const longest: OrderDetails = {
      ...DELIVERY,
      city: "c".repeat(60),
      address: "a".repeat(300),
      email: `${"e".repeat(60)}@${"d".repeat(55)}.com`,
      notes: "n".repeat(450),
    };
    expect(orderSchema.safeParse(longest).success).toBe(true);
    expect(orderNotes(longest).length).toBeLessThanOrEqual(1000);
  });
});

describe("orderWhatsAppMessage", () => {
  const line: OrderLine = {
    product: {
      sku: "AMJ-TEST-1",
      name: "Test Ring",
      slug: "test-ring",
      karat: "22K",
      grossWeightG: 5,
    } as Product,
    quantity: 1,
    unitPricePkr: 100000,
  };

  it("tells the shop who, where, what and how much", () => {
    const text = orderWhatsAppMessage("AM-1", { ...DELIVERY, notes: "Gift" }, [line]);
    for (const part of [
      "*Order AM-1*",
      "Test Customer",
      "0300 0000000",
      "Home delivery",
      "Address: House 1, Street 2, Gujrat",
      "Test Ring (AMJ-TEST-1)",
      "Notes: Gift",
    ]) {
      expect(text).toContain(part);
    }
  });

  it("quotes the weight the customer saw beside the price, not the gross", () => {
    const priced = { ...line, product: { ...line.product, pricedWeightG: 4.5 } };
    const text = orderWhatsAppMessage("AM-1", COLLECT, [priced]);
    expect(text).toContain("4.500 g");
    expect(text).not.toContain("5.000 g");
  });

  it("carries no address for a collection", () => {
    const text = orderWhatsAppMessage("AM-1", COLLECT, [line]);
    expect(text).toContain("Collect from shop");
    expect(text).not.toContain("Address:");
  });
});
