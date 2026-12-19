#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OpenAPI 与 fixtures 校验（CI 与本地通用）。

依赖（可选，缺失时跳过对应校验）：
    pip install pyyaml openapi-spec-validator jsonschema

用法：
    python3 tools/validate_openapi.py
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

try:
    import yaml
except ImportError:
    print("缺少 pyyaml，跳过 OpenAPI 校验（pip install pyyaml）")
    sys.exit(0)


def convert_nullable(node):
    """OpenAPI 3.0 nullable -> JSON Schema type 数组，便于 jsonschema 校验。"""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k == "nullable":
                continue
            out[k] = convert_nullable(v)
        if node.get("nullable") and "type" in out and isinstance(out["type"], str):
            out["type"] = [out["type"], "null"]
        return out
    if isinstance(node, list):
        return [convert_nullable(x) for x in node]
    return node


def main():
    spec = yaml.safe_load((ROOT / "openapi.yaml").read_text(encoding="utf-8"))
    paths = spec.get("paths", {})
    ops = sum(
        len([m for m in methods if m in ("get", "post", "put", "patch", "delete")])
        for methods in paths.values()
    )
    schemas = spec.get("components", {}).get("schemas", {})
    print(f"OpenAPI: {len(paths)} paths / {ops} operations / {len(schemas)} schemas")
    assert len(paths) == 12, f"expected 12 paths, got {len(paths)}"
    assert ops == 13, f"expected 13 operations, got {ops}"

    # 1) 规范校验（可选）
    try:
        from openapi_spec_validator import validate_spec
        validate_spec(spec)
        print("openapi-spec-validator: OK")
    except ImportError:
        print("openapi-spec-validator 未安装，跳过规范级校验")

    # 2) 13 个错误码 ↔ ErrorCode enum
    error_codes = set(schemas["ErrorCode"]["enum"])
    for p in (ROOT / "fixtures" / "errors").glob("*.json"):
        code = json.loads(p.read_text(encoding="utf-8"))["error"]["code"]
        assert code in error_codes, f"{p.name}: {code} 不在 ErrorCode 枚举中"
    print(f"error fixtures: {len(list((ROOT / 'fixtures' / 'errors').glob('*.json')))} 个，错误码均在 ErrorCode 枚举中")

    # 3) fixtures 符合 schema（可选 jsonschema）
    try:
        import jsonschema
    except ImportError:
        print("jsonschema 未安装，跳过 fixture schema 校验")
        return

    components = convert_nullable(spec["components"]["schemas"])

    def check(fixture_rel, schema_name):
        data = json.loads((ROOT / "fixtures" / fixture_rel).read_text(encoding="utf-8"))
        schema = dict(components[schema_name])
        # 解析本地 $ref 到 components
        validator = jsonschema.Draft7Validator(schema, resolver=jsonschema.RefResolver.from_schema(
            {"components": {"schemas": components}}, store={
                f"#/components/schemas/{k}": v for k, v in components.items()
            }))
        errs = list(validator.iter_errors(data))
        assert not errs, f"{fixture_rel} 不符合 {schema_name}: {errs[0].message}"
        print(f"  ✓ {fixture_rel} ⊨ {schema_name}")

    check("work-list.json", "WorkList")
    check("work-detail.json", "WorkDetail")
    check("work-created.json", "WorkCreated")
    check("certificate.json", "Certificate")
    print("fixture schema 校验通过")


if __name__ == "__main__":
    main()
