"""
AgriVision Agronomy Knowledge Graph (GraphRAG) & Deterministic Guardrail
------------------------------------------------------------------------
Provides multi-hop agronomic reasoning across:
  Disease -> Pathogen -> Vector -> MicroclimateRisk -> AllowedActives / ForbiddenActives / FertilizerRules
Plus a deterministic post-generation guardrail that prevents dangerous clinical hallucinations
(e.g. recommending fungicides for viral Tungro or bacterial BLB, or recommending heavy Urea during Blast/BLB).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


@dataclass
class GraphEdge:
    source: str
    relation: str
    target: str
    note: str = ""


class AgronomyKnowledgeGraph:
    def __init__(self) -> None:
        self.nodes: Dict[str, Dict[str, Any]] = {}
        self.edges: List[GraphEdge] = []
        self._build_default_graph()

    def add_node(self, node_id: str, node_type: str, label: str, **attrs: Any) -> None:
        self.nodes[node_id] = {"id": node_id, "type": node_type, "label": label, **attrs}

    def add_edge(self, source: str, relation: str, target: str, note: str = "") -> None:
        self.edges.append(GraphEdge(source=source, relation=relation, target=target, note=note))

    def _build_default_graph(self) -> None:
        # Diseases
        self.add_node("rice_blast", "Disease", "Blas Padi (Rice Blast)",
                      crop="padi", pathogen_type="jamur",
                      aliases=["blas", "blast", "potong leher", "pyricularia", "magnaporthe", "bercak belah ketupat"])
        self.add_node("rice_bacterial_leaf_blight", "Disease", "Hawar Daun Bakteri (BLB / Kresek)",
                      crop="padi", pathogen_type="bakteri",
                      aliases=["blb", "kresek", "hawar daun bakteri", "xanthomonas", "lendir bakteri"])
        self.add_node("rice_brown_spot", "Disease", "Bercak Cokelat Padi (Brown Spot)",
                      crop="padi", pathogen_type="jamur",
                      aliases=["bercak cokelat", "brown spot", "bipolaris", "helminthosporium"])
        self.add_node("rice_tungro", "Disease", "Penyakit Tungro Padi",
                      crop="padi", pathogen_type="virus",
                      aliases=["tungro", "virus tungro", "kerdil kuning", "wereng hijau"])
        self.add_node("rice_healthy", "Disease", "Daun Padi Sehat",
                      crop="padi", pathogen_type="sehat",
                      aliases=["sehat", "healthy", "normal"])

        # Pathogens & Vectors
        self.add_node("path_magnaporthe", "Pathogen", "Jamur Magnaporthe oryzae (Pyricularia oryzae)")
        self.add_node("path_xanthomonas", "Pathogen", "Bakteri Xanthomonas oryzae pv. oryzae")
        self.add_node("path_bipolaris", "Pathogen", "Jamur Bipolaris oryzae")
        self.add_node("path_rtbv_rtsv", "Pathogen", "Kompleks Virus RTBV + RTSV")
        self.add_node("vec_wereng_hijau", "Vector", "Wereng Hijau (Nephotettix virescens)")

        # Treatments / Actives (with FRAC / IRAC codes)
        self.add_node("act_trisiklazol", "ActiveIngredient", "Trisiklazol (FRAC I1 - Fungisida spesifik Blas)")
        self.add_node("act_azoksistrobin", "ActiveIngredient", "Azoksistrobin (FRAC 11 - Fungisida Strobilurin)")
        self.add_node("act_isoprotiolan", "ActiveIngredient", "Isoprotiolan (FRAC 6 - Fungisida sistemik)")
        self.add_node("act_tembaga", "ActiveIngredient", "Tembaga Hidroksida / Oksiklorida (FRAC M01 - Bakterisida)")
        self.add_node("act_paenibacillus", "ActiveIngredient", "Agens Hayati Paenibacillus polymyxa / Pseudomonas fluorescens")
        self.add_node("act_mankozeb", "ActiveIngredient", "Mankozeb / Propineb (FRAC M03 - Fungisida kontak)")
        self.add_node("act_difenokonazol", "ActiveIngredient", "Difenokonazol / Propikonazol (FRAC 3 - Fungisida Triazol)")
        self.add_node("act_imidakloprid", "ActiveIngredient", "Imidakloprid / Tiametoksam (IRAC 4A - Insektisida vektor)")
        self.add_node("act_pimetrozin", "ActiveIngredient", "Pimetrozin / Buprofezin (IRAC 9B/16 - Insektisida selektif wereng)")
        self.add_node("act_eradikasi", "Action", "Eradikasi / cabut rumpun terinfeksi berat dan benamkan")

        # Forbidden / Caution nodes
        self.add_node("forbid_fungisida", "Forbidden", "Fungisida murni (tidak efektif untuk bakteri/virus)")
        self.add_node("forbid_urea_berlebih", "Forbidden", "Pemupukan Urea / Nitrogen berlebihan")
        self.add_node("forbid_piretroid", "Forbidden", "Insektisida piretroid spektrum luas berulang (memicu resurgensi wereng)")

        # Microclimate Risk Rules
        self.add_node("clim_high_rh", "Microclimate", "Kelembapan udara >85% atau kebasahan daun >80%")
        self.add_node("clim_warm_wet", "Microclimate", "Suhu 25-32°C disertai hujan/angin kencang")
        self.add_node("clim_nutrient_stress", "Microclimate", "Stres kekurangan hara Kalium (K) / lahan kurang subur")

        # --- Edges ---
        # Blast
        self.add_edge("rice_blast", "CAUSED_BY", "path_magnaporthe")
        self.add_edge("rice_blast", "AGGRAVATED_BY", "clim_high_rh", "Spora berkecambah cepat saat embun >8 jam.")
        self.add_edge("rice_blast", "TREATED_WITH", "act_trisiklazol", "Pilihan utama fase awal/sedang.")
        self.add_edge("rice_blast", "TREATED_WITH", "act_azoksistrobin", "Rotasi FRAC untuk cegah resistensi.")
        self.add_edge("rice_blast", "TREATED_WITH", "act_isoprotiolan", "Alternatif sistemik.")
        self.add_edge("rice_blast", "FORBIDDEN_TREATMENT", "forbid_urea_berlebih", "Nitrogen berlebih melunakkan jaringan daun.")
        self.add_edge("act_trisiklazol", "ROTATE_WITH", "act_azoksistrobin", "Jangan pakai FRAC sama >2x berturut-turut.")

        # BLB
        self.add_edge("rice_bacterial_leaf_blight", "CAUSED_BY", "path_xanthomonas")
        self.add_edge("rice_bacterial_leaf_blight", "AGGRAVATED_BY", "clim_warm_wet", "Bakteri menyebar via percikan hujan & genangan.")
        self.add_edge("rice_bacterial_leaf_blight", "TREATED_WITH", "act_tembaga", "Bakterisida kontak berbasis tembaga.")
        self.add_edge("rice_bacterial_leaf_blight", "TREATED_WITH", "act_paenibacillus", "Pengendalian hayati ramah lingkungan.")
        self.add_edge("rice_bacterial_leaf_blight", "FORBIDDEN_TREATMENT", "forbid_fungisida", "BLB disebabkan bakteri, bukan jamur.")
        self.add_edge("rice_bacterial_leaf_blight", "FORBIDDEN_TREATMENT", "forbid_urea_berlebih", "Urea memperparah penyebaran kresek.")

        # Brown Spot
        self.add_edge("rice_brown_spot", "CAUSED_BY", "path_bipolaris")
        self.add_edge("rice_brown_spot", "AGGRAVATED_BY", "clim_nutrient_stress", "Erat terkait defisiensi Kalium (K) & drainase buruk.")
        self.add_edge("rice_brown_spot", "TREATED_WITH", "act_mankozeb", "Fungisida protektif spektrum luas.")
        self.add_edge("rice_brown_spot", "TREATED_WITH", "act_difenokonazol", "Fungisida sistemik bila bercak meluas.")

        # Tungro
        self.add_edge("rice_tungro", "CAUSED_BY", "path_rtbv_rtsv")
        self.add_edge("rice_tungro", "TRANSMITTED_BY", "vec_wereng_hijau", "Pengendalian wajib memutus populasi vektor.")
        self.add_edge("rice_tungro", "TREATED_WITH", "act_eradikasi", "Cabut tanaman terinfeksi dini agar tidak jadi sumber inokulum.")
        self.add_edge("rice_tungro", "TREATED_WITH", "act_pimetrozin", "Kendalikan vektor wereng hijau secara selektif.")
        self.add_edge("rice_tungro", "TREATED_WITH", "act_imidakloprid", "Rotasi IRAC jika populasi wereng >5 ekor/rumpun.")
        self.add_edge("rice_tungro", "FORBIDDEN_TREATMENT", "forbid_fungisida", "Tungro adalah VIRUS; fungisida tidak menyembuhkan virus.")
        self.add_edge("rice_tungro", "FORBIDDEN_TREATMENT", "forbid_piretroid", "Piretroid membunuh musuh alami & memicu ledakan wereng.")
        self.add_edge("act_pimetrozin", "ROTATE_WITH", "act_imidakloprid", "Rotasi golongan IRAC 9B <-> 4A.")

    def stats(self) -> Dict[str, int]:
        return {"nodes": len(self.nodes), "edges": len(self.edges)}

    def detect_disease_codes(self, query_text: str, explicit_code: Optional[str] = None) -> List[str]:
        found: List[str] = []
        if explicit_code and explicit_code in self.nodes:
            found.append(explicit_code)
        q = (query_text or "").lower()
        for node_id, data in self.nodes.items():
            if data.get("type") != "Disease":
                continue
            if node_id in found:
                continue
            if node_id.replace("_", " ") in q or any(alias in q for alias in data.get("aliases", [])):
                found.append(node_id)
        return found

    def query_multihop(
        self,
        query_text: str,
        disease_code: Optional[str] = None,
        telemetry: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        codes = self.detect_disease_codes(query_text, disease_code)
        facts: List[str] = []
        warnings: List[str] = []
        allowed_actives: List[str] = []
        forbidden_items: List[str] = []

        for code in codes:
            dnode = self.nodes[code]
            facts.append(f"[Graph] Penyakit: {dnode['label']} (tipe patogen: {dnode.get('pathogen_type', '-')}).")
            outgoing = [e for e in self.edges if e.source == code]
            for e in outgoing:
                tnode = self.nodes.get(e.target, {"label": e.target})
                note_suffix = f" ({e.note})" if e.note else ""
                if e.relation == "CAUSED_BY":
                    facts.append(f"[Graph] Penyebab {dnode['label']}: {tnode['label']}{note_suffix}")
                elif e.relation == "TRANSMITTED_BY":
                    facts.append(f"[Graph] Vektor penular: {tnode['label']}{note_suffix}")
                elif e.relation == "TREATED_WITH":
                    allowed_actives.append(tnode["label"])
                    facts.append(f"[Graph] Opsi pengendalian direkomendasikan: {tnode['label']}{note_suffix}")
                    # 2-hop: check rotation partners
                    rotations = [r for r in self.edges if r.source == e.target and r.relation == "ROTATE_WITH"]
                    for rot in rotations:
                        rnode = self.nodes.get(rot.target, {"label": rot.target})
                        facts.append(f"[Graph 2-Hop Rotasi] {tnode['label']} -> rotasi dengan {rnode['label']} ({rot.note})")
                elif e.relation == "FORBIDDEN_TREATMENT":
                    forbidden_items.append(tnode["label"])
                    warnings.append(f"LARANGAN KLINIS ({dnode['label']}): Hindari {tnode['label']}{note_suffix}")
                elif e.relation == "AGGRAVATED_BY":
                    facts.append(f"[Graph] Pemicu lingkungan: {tnode['label']}{note_suffix}")

        # Telemetry-aware multi-hop reasoning
        if telemetry:
            rh = telemetry.get("air_humidity")
            lm = telemetry.get("leaf_moisture")
            temp = telemetry.get("ambient_temp")
            try:
                if (rh is not None and float(rh) >= 85) or (lm is not None and float(lm) >= 80):
                    facts.append(
                        f"[Graph Iklim Mikro] Kelembapan tinggi (RH={rh}%, Daun={lm}%) -> "
                        "risiko perkecambahan spora jamur & penyebaran bakteri meningkat; kurangi genangan dan tunda Urea."
                    )
                if temp is not None and float(temp) >= 32:
                    facts.append(
                        f"[Graph Iklim Mikro] Suhu tinggi ({temp}°C) -> hindari penyemprotan pestisida siang hari; semprot pagi (<08.30) atau sore (>16.00)."
                    )
            except (TypeError, ValueError):
                pass

        return {
            "detected_diseases": codes,
            "facts": facts,
            "warnings": warnings,
            "allowed_actives": allowed_actives,
            "forbidden_items": forbidden_items,
        }


# --- Deterministic Agronomic Guardrail ---

_FUNGICIDE_PATTERN = re.compile(
    r"\b(fungisida|trisiklazol|azoksistrobin|mankozeb|propikonazol|difenokonazol|isoprotiolan|karbendazim)\b",
    re.IGNORECASE,
)
_UREA_BOOST_PATTERN = re.compile(
    r"(tambah(kan)?|tingkat(kan)?|berikan)\s+[^.\n]{0,35}\b(urea|nitrogen\s+tinggi)\b",
    re.IGNORECASE,
)
_NEGATION_BEFORE = re.compile(
    r"(jangan|hindari|tidak\s+efektif|tidak\s+perlu|bukan|hentikan|kurangi|tunda)\s+[^.\n]{0,45}$",
    re.IGNORECASE,
)


def _has_affirmative_mention(text: str, pattern: re.Pattern[str]) -> Optional[str]:
    for match in pattern.finditer(text):
        prefix = text[max(0, match.start() - 55) : match.start()]
        if not _NEGATION_BEFORE.search(prefix):
            return match.group(0)
    return None


def validate_agronomic_output(
    text: str,
    disease_code: Optional[str] = None,
    actions: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Deterministic clinical safety check on LLM-generated text and actions.
    Blocks/flags dangerous mismatches:
      - Recommending fungicides for viral (rice_tungro) or bacterial (rice_bacterial_leaf_blight) diseases.
      - Recommending heavy Urea/Nitrogen boost during Blast or BLB.
    """
    combined_text = text or ""
    if actions:
        for a in actions:
            combined_text += "\n" + str(a.get("title", "")) + " " + str(a.get("description", ""))

    violations: List[str] = []
    correction_notes: List[str] = []

    if disease_code in ("rice_tungro", "rice_bacterial_leaf_blight"):
        bad_fung = _has_affirmative_mention(combined_text, _FUNGICIDE_PATTERN)
        if bad_fung:
            pathogen = "virus (Tungro)" if disease_code == "rice_tungro" else "bakteri (BLB)"
            violations.append(f"Rekomendasi fungisida ('{bad_fung}') terdeteksi untuk penyakit {pathogen}.")
            if disease_code == "rice_tungro":
                correction_notes.append(
                    "Catatan Keselamatan Agronomi: Tungro disebabkan oleh VIRUS, sehingga fungisida tidak efektif. "
                    "Fokus pada pengendalian vektor wereng hijau (Pimetrozin/Imidakloprid) dan pencabutan tanaman terinfeksi berat."
                )
            else:
                correction_notes.append(
                    "Catatan Keselamatan Agronomi: Hawar Daun Bakteri disebabkan oleh BAKTERI, bukan jamur. "
                    "Hindari fungisida murni; gunakan bakterisida berbahan tembaga atau agens hayati Paenibacillus polymyxa."
                )

    if disease_code in ("rice_blast", "rice_bacterial_leaf_blight"):
        bad_urea = _has_affirmative_mention(combined_text, _UREA_BOOST_PATTERN)
        if bad_urea:
            violations.append(f"Rekomendasi penambahan Urea/Nitrogen ('{bad_urea}') saat infeksi {disease_code}.")
            correction_notes.append(
                "Catatan Keselamatan Agronomi: Hindari penambahan Urea/Nitrogen berlebih saat infeksi Blas atau Hawar Daun Bakteri "
                "karena membuat jaringan daun lunak dan mempercepat penularan; imbangi dengan Kalium (KCl)."
            )

    sanitized_text = text or ""
    if correction_notes:
        sanitized_text = sanitized_text.rstrip() + "\n\n" + "\n".join(correction_notes)

    return {
        "passed": len(violations) == 0,
        "violations": violations,
        "correction_notes": correction_notes,
        "sanitized_text": sanitized_text,
    }
