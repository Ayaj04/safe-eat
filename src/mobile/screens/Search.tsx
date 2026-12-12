import React, { useState } from "react";
import { Text, View, Image } from "react-native";
import type { Product } from "@safeeat/core";
import { api } from "../lib/api";
import { useApp } from "../lib/store";
import {
  Button,
  Card,
  Field,
  H1,
  H2,
  P,
  ErrorText,
  useTask,
  styles,
} from "../components/ui";
import type { Navigate } from "./Home";
export function SearchScreen({ go }: { go: Navigate }) {
  const app = useApp(),
    task = useTask();
  const [query, setQuery] = useState(""),
    [products, setProducts] = useState<Product[]>([]),
    [searched, setSearched] = useState(false);
  const search = () =>
    task.run(async () => {
      const data = await api<{ products: Product[] }>(
        "/products/search?q=" + encodeURIComponent(query.trim()),
      );
      setProducts(data.products);
      setSearched(true);
      await app.cacheProducts(data.products);
    });
  return (
    <>
      <Text style={styles.eyebrow}>OPEN FOOD FACTS</Text>
      <H1>Find your product</H1>
      <P>
        Search a product name or brand, then check the information against your
        package.
      </P>
      <Field
        label="Product name or brand"
        value={query}
        onChangeText={setQuery}
        placeholder="e.g. oat biscuits"
        returnKeyType="search"
        onSubmitEditing={() => {
          if (query.trim().length >= 2 && app.online) void search();
        }}
      />
      <Button
        label="Search products"
        busy={task.busy}
        disabled={
          !app.online || app.owner === "guest" || query.trim().length < 2
        }
        onPress={() => void search()}
      />
      <ErrorText message={task.error} />
      {(!app.online || app.owner === "guest") && (
        <Card>
          <H2>
            {!app.online ? "You’re offline" : "Sign in for product search"}
          </H2>
          <P>
            Fresh product searches need an internet connection and account.
            Cached products and manual checks remain available.
          </P>
        </Card>
      )}
      {searched && !products.length && (
        <Card>
          <H2>No products found</H2>
          <P>
            Try another name, photograph the current label, or enter its
            ingredients.
          </P>
          <Button
            label="Enter ingredients instead"
            secondary
            onPress={() => go("manual")}
          />
        </Card>
      )}
      {products.map((p) => (
        <ProductRow key={p.id} product={p} go={go} />
      ))}
      {app.cache.products.length > 0 && (
        <>
          <H2>Saved product snapshots</H2>
          <P small>
            Cached information may be outdated. Verify the current package.
          </P>
          {app.cache.products.map((p) => (
            <ProductRow key={p.id} product={{ ...p, cached: true }} go={go} />
          ))}
        </>
      )}
      <P small>
        Source: Open Food Facts contributors · ODbL. Community records may be
        incomplete or in another language.
      </P>
    </>
  );
}
function ProductRow({ product: p, go }: { product: Product; go: Navigate }) {
  return (
    <Card>
      <View style={styles.row}>
        {p.image && (
          <Image
            source={{ uri: p.image }}
            style={{ width: 64, height: 80 }}
            resizeMode="contain"
            accessibilityLabel={p.name}
          />
        )}
        <View style={{ flex: 1 }}>
          <H2>{p.name}</H2>
          <P small>
            {p.brand || "Brand unavailable"} ·{" "}
            {p.quantity || "Quantity unavailable"}
          </P>
        </View>
      </View>
      <P small>
        {p.cached ? "Cached snapshot" : "Fetched record"} ·{" "}
        {new Date(p.fetchedAt).toLocaleString()}
      </P>
      <Button
        label="Preview product"
        secondary
        onPress={() => go("product", p)}
      />
    </Card>
  );
}
export function ProductScreen({
  product: p,
  go,
}: {
  product: Product;
  go: Navigate;
}) {
  return (
    <>
      <Text style={styles.eyebrow}>PRODUCT PREVIEW</Text>
      <H1>{p.name}</H1>
      <P>
        {p.brand || "Brand unavailable"} ·{" "}
        {p.quantity || "Quantity unavailable"}
      </P>
      {p.image && (
        <Image
          source={{ uri: p.image }}
          style={{ height: 170, width: "100%" }}
          resizeMode="contain"
          accessibilityLabel={p.name}
        />
      )}
      <Card>
        <H2>Ingredient information</H2>
        <P>
          {p.ingredients ||
            "No ingredient list available. Use the physical package to add it."}
        </P>
        <P>Contains: {p.contains || "Not provided"}</P>
        <P>Traces: {p.traces || "Not provided"}</P>
        <P small>
          Language: {p.language || "Not specified"}. Empty declarations do not
          establish safety.
        </P>
      </Card>
      <P small>
        {p.source} · {p.cached ? "Cached" : "Fetched"}{" "}
        {new Date(p.fetchedAt).toLocaleString()}
      </P>
      <Button
        label="Review ingredients & analyze"
        onPress={() => go("manual", { product: p })}
      />
      <Button
        label="Photograph the current package"
        secondary
        onPress={() => go("capture", { product: p })}
      />
      <P small>
        A current physical label takes priority over a database record.
        Differences will be shown for review.
      </P>
    </>
  );
}
