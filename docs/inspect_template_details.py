import docx

doc = docx.Document(r'c:\Users\Admin\Downloads\CollabIDE-demo\docs\fyp report format.docx')
print(f"Total sections: {len(doc.sections)}")
for i, s in enumerate(doc.sections):
    print(f"\n--- Section {i} ---")
    print(f"Dimensions: {s.page_width.inches:.2f} x {s.page_height.inches:.2f} inches")
    print(f"Margins (in): Top={s.top_margin.inches:.2f}, Bottom={s.bottom_margin.inches:.2f}, Left={s.left_margin.inches:.2f}, Right={s.right_margin.inches:.2f}")
    print(f"Header distance: {s.header_distance.inches:.2f} in, Footer distance: {s.footer_distance.inches:.2f} in")
    print(f"Different first page: {s.different_first_page_header_footer}")
    
    # Inspect header
    hp = [p.text for p in s.header.paragraphs if p.text.strip()]
    fp = [p.text for p in s.footer.paragraphs if p.text.strip()]
    print(f"Header: {hp}")
    print(f"Footer: {fp}")

print("\n--- Key Styles ---")
for s in doc.styles:
    if any(k in s.name.lower() for k in ['heading', 'toc', 'normal', 'title', 'subtitle', 'body']):
        f = s.font
        sz = f"{f.size.pt}pt" if f.size else "default"
        print(f"Style: '{s.name}' (id={s.style_id}) | Font: {f.name} {sz} | Bold: {f.bold}")
